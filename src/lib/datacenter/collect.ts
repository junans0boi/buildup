import { continentOf } from "../player/continent";
import { blockReason, parsePlayerInfo, type PlayerAbility } from "./parse";

// 넥슨 FC온라인 데이터센터 수집기. SPEC.md 제약: 기기별 하루 상한, 필요한 페이지만, 요청 간격을 둔다.
// 여러 기기 분산 수집은 worker.ts(큐·전역 중지 플래그·요청 로그)가 이 요청기를 쓴다.
// 막히면 즉시 멈추고 우회하지 않는다(프록시·쿠키 위조·캡차 처리 없음, 재시도 없음).

export const ORIGIN = "https://fconline.nexon.com";
/** 사이트 이름만 밝힌다. 개인정보(이메일·계정)는 넣지 않는다. */
export const USER_AGENT = "BuildUp-datacenter-collector/0.1 (FC Online beginner guide, non-commercial; daily, 3s interval)";
export const MIN_GAP_MS = 3000;
export const DEFAULT_MAX_REQUESTS = 300;
/** 이보다 오래 걸리면 끊고 느려짐(차단 조짐)으로 본다. */
export const TIMEOUT_MS = 30_000;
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

/** ms: 응답 시간(간격 대기는 빼고 보낸 때부터 본문을 다 받을 때까지). */
export interface Reply { status: number; body: string; ms: number }

export interface Requester {
  get(path: string, headers?: Record<string, string>): Promise<Reply>;
  postAbility(spid: number): Promise<Reply>;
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
    const res = await deps.fetch(ORIGIN + path, {
      ...init,
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": USER_AGENT, ...init.headers },
    });
    const body = await res.text();
    return { status: res.status, body, ms: deps.now() - last };
  }
  return {
    get: (path, headers) => send(path, { method: "GET", headers }),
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

export async function saveAbility(db: Db, spid: number, a: PlayerAbility) {
  const d = a.details;
  // 이름 표 먼저. 리그는 응답에 이름이 없어 번호만 남긴다.
  if (d.leagueId !== null) await db.query("insert into datacenter_league (id) values ($1) on conflict do nothing", [d.leagueId]);
  if (d.club) await db.query("insert into datacenter_club (id, name) values ($1, $2) on conflict (id) do update set name = excluded.name", [d.club.id, d.club.name]);
  if (d.nation)
    await db.query("insert into datacenter_nation (id, name, continent) values ($1, $2, $3) on conflict (id) do update set name = excluded.name, continent = excluded.continent",
      [d.nation.id, d.nation.name, continentOf(d.nation.name)]);
  await db.query(
    `insert into datacenter_player (spid, stats, position, position_ovr, pay, height, weight, foot, foot_left, foot_right, traits, team_colors,
       birth, physique, skill_move, reputation, league_id, club_id, nation_id, collected_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, now())
     on conflict (spid) do update set stats = excluded.stats, position = excluded.position, position_ovr = excluded.position_ovr, pay = excluded.pay,
       height = excluded.height, weight = excluded.weight, foot = excluded.foot, foot_left = excluded.foot_left, foot_right = excluded.foot_right,
       traits = excluded.traits, team_colors = excluded.team_colors, birth = excluded.birth, physique = excluded.physique, skill_move = excluded.skill_move,
       reputation = excluded.reputation, league_id = excluded.league_id, club_id = excluded.club_id, nation_id = excluded.nation_id, collected_at = now()`,
    [spid, JSON.stringify(a.stats), a.position, JSON.stringify(a.positionOvr), a.pay, a.height, a.weight, a.foot?.main ?? null, a.foot?.left ?? null, a.foot?.right ?? null, a.traits, a.teamColors && JSON.stringify(a.teamColors),
      d.birth, d.physique, d.skillMove, d.reputation, d.leagueId, d.club?.id ?? null, d.nation?.id ?? null],
  );
}
