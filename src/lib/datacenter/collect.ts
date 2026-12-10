import { blockReason, parsePlayerAbility, parsePlayerInfo, type PlayerAbility } from "./parse";

// 넥슨 FC온라인 데이터센터 수집기. SPEC.md 제약: 하루 1회, 필요한 페이지만, 요청 간격을 둔다.
// 막히면 즉시 멈추고 우회하지 않는다(프록시·쿠키 위조·캡차 처리 없음, 재시도 없음).

export const ORIGIN = "https://fconline.nexon.com";
/** 사이트 이름만 밝힌다. 개인정보(이메일·계정)는 넣지 않는다. */
export const USER_AGENT = "BuildUp-datacenter-collector/0.1 (FC Online beginner guide, non-commercial; daily, 3s interval)";
export const MIN_GAP_MS = 3000;
export const DEFAULT_MAX_REQUESTS = 300;
export const SOURCE = "datacenter";
/** 해리 케인. docs/feasibility.md 시험에 쓴 카드. */
export const DEFAULT_PROBE_SPID = 866202126;

/** 차단·제한·형식 변경으로 멈춘 경우. 재시도하지 말고 사람이 확인한다. */
export class StopError extends Error {}

export interface Deps {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}
export const realDeps: Deps = {
  fetch: (url, init) => fetch(url, init),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => Date.now(),
};

export interface Requester {
  get(path: string): Promise<{ status: number; body: string }>;
  postAbility(spid: number): Promise<{ status: number; body: string }>;
  readonly count: number;
}

/** 모든 요청이 지나는 한 곳. 간격(최소 3초)과 1회 상한을 여기서 강제한다. */
export function createRequester(deps: Deps, opts: { gapMs?: number; maxRequests?: number } = {}): Requester {
  const gap = Math.max(opts.gapMs ?? MIN_GAP_MS, MIN_GAP_MS);
  const max = opts.maxRequests ?? DEFAULT_MAX_REQUESTS;
  let count = 0;
  let last = -Infinity;
  async function send(path: string, init: RequestInit) {
    if (count >= max) throw new StopError(`1회 요청 상한 ${max}회에 닿아 멈춥니다.`);
    const wait = last + gap - deps.now();
    if (wait > 0) await deps.sleep(wait);
    count++;
    last = deps.now();
    // redirect: manual — 로그인·차단 페이지로 넘어가면 따라가지 않고 멈춘다.
    const res = await deps.fetch(ORIGIN + path, { ...init, redirect: "manual", headers: { "User-Agent": USER_AGENT, ...init.headers } });
    return { status: res.status, body: await res.text() };
  }
  return {
    get: (path) => send(path, { method: "GET" }),
    // 본문은 datacenter.js의 DataCenter.GetPlayerAbility(spid, 1, 0, 0, 0, 0, 0, 0, 0)와 같다(1강, 팀컬러 없음).
    postAbility: (spid) =>
      send("/datacenter/PlayerAbility", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" },
        body: `spid=${spid}&n1Strong=1&n1Grow=0&n4TeamColorId=0&n4TeamColorLv=0&n4TeamColorId_Enhance=0&n4TeamColorLv_Enhance=0&n4TeamColorId_Feature=0&n1Change=0&strPlayerImg=&rd=${Math.random()}`,
      }),
    get count() {
      return count;
    },
  };
}

const infoPath = (spid: number) => `/DataCenter/PlayerInfo?spid=${spid}&n1Strong=1`;

export interface ProbeFile { file: string; status: number; bytes: number; problem: string | null }

/**
 * --probe: spid 1~3개에 PlayerInfo GET 1회, PlayerAbility POST 1회씩. 응답 원본을 저장해 파서 작성에 쓴다.
 * 막히면 그 응답까지 저장하고 멈춘다.
 */
export async function probe(req: Requester, spids: number[], save: (file: string, body: string) => Promise<void>): Promise<ProbeFile[]> {
  if (spids.length < 1 || spids.length > 3) throw new Error("probe는 spid 1~3개만 받습니다.");
  const out: ProbeFile[] = [];
  for (const spid of spids) {
    for (const [file, call] of [
      [`PlayerInfo-${spid}.html`, () => req.get(infoPath(spid))],
      [`PlayerAbility-${spid}.html`, () => req.postAbility(spid)],
    ] as const) {
      const { status, body } = await call();
      await save(file, body);
      let problem = blockReason(status, body);
      if (!problem && file.startsWith("PlayerInfo")) {
        try {
          parsePlayerInfo(body, spid);
        } catch (e) {
          problem = (e as Error).message;
        }
      }
      out.push({ file, status, bytes: Buffer.byteLength(body), problem });
      if (problem) return out; // 막혔으면 다음 요청을 보내지 않는다.
    }
  }
  return out;
}

export interface Db {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

/** 오늘(한국 시간) 일반 수집을 이미 돌렸는가. 실패·중단한 날도 돈 것으로 친다(다시 두드리지 않는다). */
export async function ranToday(db: Db): Promise<boolean> {
  const { rows } = await db.query(
    "select 1 from collect_log where source = $1 and (fetched_at at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date limit 1",
    [SOURCE],
  );
  return rows.length > 0;
}

/** 기본 대상: ranker_stat에 있는 카드 + 사용자가 준 spid. 오래 안 받은 것부터. 전체 9.4만 장은 기본값이 아니다. */
export async function targetSpids(db: Db, extra: number[]): Promise<number[]> {
  const { rows } = await db.query(
    `select t.spid from (select spid from ranker_stat union select unnest($1::int[])) t
     left join datacenter_player d on d.spid = t.spid
     order by d.collected_at nulls first, t.spid`,
    [extra],
  );
  return rows.map((r) => Number(r.spid));
}

export async function saveAbility(db: Db, spid: number, a: PlayerAbility) {
  await db.query(
    `insert into datacenter_player (spid, stats, position, position_ovr, pay, height, weight, foot, foot_left, foot_right, traits, collected_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
     on conflict (spid) do update set stats = excluded.stats, position = excluded.position, position_ovr = excluded.position_ovr, pay = excluded.pay,
       height = excluded.height, weight = excluded.weight, foot = excluded.foot, foot_left = excluded.foot_left, foot_right = excluded.foot_right,
       traits = excluded.traits, collected_at = now()`,
    [spid, JSON.stringify(a.stats), a.position, JSON.stringify(a.positionOvr), a.pay, a.height, a.weight, a.foot?.main ?? null, a.foot?.left ?? null, a.foot?.right ?? null, a.traits],
  );
}

export interface CollectResult { saved: number; requests: number; stopped: string | null; skippedToday: boolean }

/**
 * 일반 수집: 대상마다 PlayerAbility POST 1회만 보낸다(PlayerInfo의 이름·시즌은 meta_player에 이미 있다).
 * 받은 즉시 저장하므로 중간에 멈춰도 받은 것은 남는다. 결과는 collect_log에 한 줄 남긴다.
 */
export async function collect(req: Requester, db: Db, spids: number[]): Promise<CollectResult> {
  if (await ranToday(db)) return { saved: 0, requests: 0, stopped: null, skippedToday: true };
  let saved = 0;
  let stopped: string | null = null;
  try {
    for (const spid of spids) {
      const { status, body } = await req.postAbility(spid);
      const reason = blockReason(status, body);
      if (reason) throw new StopError(`spid ${spid}: ${reason}`);
      await saveAbility(db, spid, parsePlayerAbility(body, spid)); // 형식이 다르면 FormatError로 멈춘다.
      saved++;
    }
  } catch (e) {
    stopped = (e as Error).message;
  }
  await db.query("insert into collect_log (source, row_count, status, error) values ($1, $2, $3, $4)", [SOURCE, saved, stopped ? "error" : "ok", stopped]);
  return { saved, requests: req.count, stopped, skippedToday: false };
}
