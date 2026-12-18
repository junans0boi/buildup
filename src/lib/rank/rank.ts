import { ORIGIN, TIMEOUT_MS, USER_AGENT, type Db } from "../datacenter/collect";
import { blockReason, FormatError } from "../datacenter/parse";
import { SQL as DC } from "../datacenter/worker";
import { FORMAT_PAUSE_MS, pgStore as pricePgStore, takeTurn, type LogRow, type Store as PriceStore } from "../price/price";
import { divisionName } from "../record/division";
import { parsePopProfile, parseProfilePopup, parseRankSearch, popupSn, type OfficialRank, type ProfileRank } from "./parse";

// 지금 공식경기 등급(넥슨 공식 랭킹 검색, 1만 위 밖이면 프로필 팝업의 등급). 시세(src/lib/price)·코치헬퍼와 같은 방식: 누가 전적을 열면 그 구단주명 하나만 묻고
// DB에 1시간 캐시한다(랭킹은 1시간마다 갱신). 랭커 목록을 훑지 않는다.
// 서버 전체 요청 간격·하루 상한(시세와 같은 순번), 전역 중지 확인, 모든 요청 로그, 같은 이름 동시 요청 합치기.
// 서버는 기다리지 않는다: 차례가 아니면 "받는 중"(wait)으로 바로 답하고 화면이 다시 묻는다. 막히면 자동 재시도·우회하지 않는다.

export const COLLECTOR = "site-rank";
export const TTL_MS = 3600_000;

/** ranked: false면 1만 위 밖. 그때 profile은 프로필 팝업에서 읽은 지금 등급(못 읽으면 없음). */
export type Found = { ranked: true; data: OfficialRank } | { ranked: false; profile?: ProfileRank };
export type RankResult = ({ ok: true } & Found) | { ok: false; reason: string; wait?: true };

export interface Store extends Pick<PriceStore, "slot" | "casSlot" | "stopReason"> {
  read(nickname: string): Promise<{ data: Found; fetchedAt: Date } | undefined>;
  write(nickname: string, data: Found): Promise<void>;
  setStop(reason: string): Promise<void>;
  lastFormatError(): Promise<Date | null>;
  log(e: LogRow): Promise<void>;
}
export interface Deps { store: Store; fetch: (url: string, init: RequestInit) => Promise<Response>; now: () => number }

/** 캐시 키. 넥슨 검색은 대소문자를 가리지 않는 것으로 본다. */
export const rankKey = (nickname: string) => nickname.trim().toLowerCase();
// 넥슨 구단주명은 12자 안팎. 제어 문자·빈 값은 묻지 않는다
export const validNickname = (s: unknown): s is string => typeof s === "string" && s.trim().length > 0 && s.length <= 30 && !/[\u0000-\u001f]/.test(s);

const get_ = (url: string, ajax = false): [string, RequestInit] => [url, {
  method: "GET",
  redirect: "manual",
  signal: AbortSignal.timeout(TIMEOUT_MS),
  headers: { "User-Agent": USER_AGENT, ...(ajax ? { "X-Requested-With": "XMLHttpRequest" } : {}) },
}];
/** 넥슨에 보내는 요청. 랭킹 화면의 구단주 검색과 같다(이번 시즌, 1쪽). */
export const rankRequest = (nickname: string) =>
  get_(`${ORIGIN}/datacenter/rank_inner?rt=1vs1&n4seasonno=0&strCharacterName=${encodeURIComponent(nickname.trim())}&n4pageno=1`, true);
/** 랭킹 밖일 때만: 구단주명 → 프로필 번호(302 Location), 그다음 프로필 팝업. */
export const profileRequest = (nickname: string) => get_(`${ORIGIN}/profile/common/PopProfile?strCharacterName=${encodeURIComponent(nickname.trim())}`);
export const popupRequest = (sn: number) => get_(`${ORIGIN}/profile/squad/popup/${sn}`);

const FAIL = "공식 랭킹을 불러오지 못했어요.";
const WAIT: RankResult = { ok: false, reason: "받는 중", wait: true };
/** 랭킹 밖으로 나온 뒤 프로필 단계가 이 시간 넘게 멈춰 있으면 처음부터 다시. */
const PROGRESS_MS = 5 * 60_000;

interface Reply { status: number; location: string | null; body: string }

/** 요청 한 번에 필요한 것만(구단주 등급 캐시 읽기·쓰기는 빼고). 랭킹 첫 쪽(./top.ts)도 같은 차례·중지·로그를 쓴다. */
export type StepStore = Omit<Store, "read" | "write">;
export interface StepDeps { store: StepStore; fetch: Deps["fetch"]; now: Deps["now"] }

// 요청 하나: 중지·형식 쉼·차례 확인, 보내고, 차단·형식 오류면 기록하고 실패. 로그·중지 사유에 구단주명은 남기지 않는다
export async function step<T>(
  d: StepDeps,
  label: string, req: [string, RequestInit], read: (r: Reply) => T, detail: (v: T) => string, redirectOk?: (r: Reply) => boolean): Promise<{ v: T } | RankResult> {
  if (await d.store.stopReason()) return { ok: false, reason: FAIL };
  const fmt = await d.store.lastFormatError();
  if (fmt && d.now() - fmt.getTime() < FORMAT_PAUSE_MS) return { ok: false, reason: FAIL };
  const turn = await takeTurn(d.store, d.now);
  if (turn === "wait") return WAIT;
  if (turn === "cap") return { ok: false, reason: FAIL };

  const t0 = d.now();
  let r: Reply;
  try {
    const res = await d.fetch(...req);
    r = { status: res.status, location: res.headers.get("location"), body: await res.text() };
  } catch (e) {
    const timeout = (e as Error).name === "TimeoutError";
    await d.store.log({ spid: null, status: null, bytes: null, ms: null, result: timeout ? "slow" : "error", detail: `${label} ${(e as Error).message}` });
    if (timeout) await d.store.setStop(`${label}: ${TIMEOUT_MS / 1000}초 안에 응답 없음`);
    return { ok: false, reason: FAIL };
  }
  const ms = d.now() - t0, bytes = Buffer.byteLength(r.body);
  const block = redirectOk?.(r) ? null : blockReason(r.status, r.body);
  if (block) {
    await d.store.log({ spid: null, status: r.status, bytes, ms, result: "block", detail: `${label} ${block}` });
    await d.store.setStop(`${label}: ${block}`);
    return { ok: false, reason: FAIL };
  }
  let v: T;
  try {
    v = read(r);
  } catch (e) {
    if (!(e instanceof FormatError)) throw e;
    await d.store.log({ spid: null, status: r.status, bytes, ms, result: "format", detail: `${label} ${e.message}` });
    return { ok: false, reason: FAIL };
  }
  await d.store.log({ spid: null, status: r.status, bytes, ms, result: "ok", detail: `${label} ${detail(v)}` });
  return { v };
}

export function createRankService(d: Deps) {
  const inflight = new Map<string, Promise<RankResult>>();
  // 랭킹 밖으로 확인된 구단주의 남은 단계(sn이 있으면 팝업만 남음). 요청마다 차례를 받아 한 번에 하나씩만 보낸다
  // shortcut: 한 프로세스 메모리에 둔다. 서버를 여러 대로 늘리면 DB로 옮긴다.
  const progress = new Map<string, { at: number; sn?: number }>();

  const done = async (k: string, data: Found): Promise<RankResult> => {
    progress.delete(k);
    await d.store.write(k, data);
    return { ok: true, ...data };
  };
  // 프로필 단계가 막히면(차단·형식·상한) 기존처럼 "1만 위 밖"만. 캐시하지 않아 다음에 다시 묻는다
  const outOnly = (k: string, r: RankResult): RankResult => {
    if (!r.ok && r.wait) return r;
    progress.delete(k);
    return { ok: true, ranked: false };
  };

  async function fetchOne(nickname: string): Promise<RankResult> {
    const k = rankKey(nickname);
    let p = progress.get(k);
    if (p && d.now() - p.at > PROGRESS_MS) p = undefined;
    if (!p) {
      const r = await step(d, "랭킹 검색", rankRequest(nickname), (x) => parseRankSearch(x.body, nickname), (v) => (v ? `${v.rank}위` : "순위 밖"));
      if (!("v" in r)) return r;
      if (r.v) return done(k, { ranked: true, data: r.v });
      progress.set(k, (p = { at: d.now() }));
    }
    if (p.sn === undefined) {
      const r = await step(d, "프로필 찾기", profileRequest(nickname), (x) => (x.status === 302 ? popupSn(x.location)! : parsePopProfile(x.body)),
        (v) => (v === null ? "없음" : "있음"), (x) => x.status === 302 && popupSn(x.location) !== null);
      if (!("v" in r)) return outOnly(k, r);
      if (r.v === null) return done(k, { ranked: false });
      p.sn = r.v;
      p.at = d.now();
    }
    const r = await step(d, "프로필 등급", popupRequest(p.sn), (x) => parseProfilePopup(x.body), (v) => (v ? `${v.manager ? "감독모드 " : ""}${divisionName(v.division)}` : "등급 없음"));
    if (!("v" in r)) return outOnly(k, r);
    return done(k, r.v ? { ranked: false, profile: r.v } : { ranked: false });
  }

  /** 1시간 안 캐시면 그것, 아니면 차례가 될 때 넥슨에 묻는다. 같은 이름 동시 요청은 한 번만. */
  async function get(nickname: string): Promise<RankResult> {
    if (!validNickname(nickname)) return { ok: false, reason: FAIL };
    const k = rankKey(nickname);
    const hit = await d.store.read(k);
    if (hit && d.now() - hit.fetchedAt.getTime() < TTL_MS) return { ok: true, ...hit.data };
    let p = inflight.get(k);
    if (!p) {
      // shortcut: 한 프로세스 안에서만 합친다. 서버를 여러 대로 늘리면 DB 잠금으로 바꾼다.
      p = fetchOne(nickname).finally(() => inflight.delete(k));
      inflight.set(k, p);
    }
    return p;
  }

  return { get };
}

const ms = (v: unknown) => (v instanceof Date ? v.getTime() : new Date(v as string).getTime());

export function pgStore(db: Db): Store {
  const base = pricePgStore(db);
  return {
    slot: base.slot,
    casSlot: base.casSlot,
    stopReason: base.stopReason,
    async read(nickname) {
      const r = (await db.query("select division, rank, points, manager, fetched_at from official_rank where nickname = $1", [nickname])).rows[0];
      if (!r) return undefined;
      const division = r.division === null ? null : Number(r.division);
      const data: Found = r.rank !== null ? { ranked: true, data: { division, rank: Number(r.rank), points: Number(r.points) } }
        : division !== null ? { ranked: false, profile: { division, manager: Boolean(r.manager) } } : { ranked: false };
      return { data, fetchedAt: new Date(ms(r.fetched_at)) };
    },
    async write(nickname, f) {
      const row = f.ranked ? [f.data.division, f.data.rank, f.data.points, false] : [f.profile?.division ?? null, null, null, f.profile?.manager ?? false];
      await db.query(
        `insert into official_rank (nickname, division, rank, points, manager, fetched_at) values ($1, $2, $3, $4, $5, now())
         on conflict (nickname) do update set division = excluded.division, rank = excluded.rank, points = excluded.points,
           manager = excluded.manager, fetched_at = now()`,
        [nickname, ...row],
      );
    },
    async setStop(reason) {
      await db.query(DC.setStop, [COLLECTOR, reason]);
    },
    async lastFormatError() {
      const r = (await db.query("select max(at) as at from datacenter_request_log where collector = $1 and result = 'format'", [COLLECTOR])).rows[0];
      return r?.at ? new Date(ms(r.at)) : null;
    },
    async log(e) {
      await db.query(DC.log, [COLLECTOR, e.spid, e.status, e.bytes, e.ms, e.result, e.detail]);
    },
  };
}
