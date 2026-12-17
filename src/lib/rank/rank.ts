import { ORIGIN, TIMEOUT_MS, USER_AGENT, type Db } from "../datacenter/collect";
import { blockReason, FormatError } from "../datacenter/parse";
import { SQL as DC } from "../datacenter/worker";
import { FORMAT_PAUSE_MS, pgStore as pricePgStore, takeTurn, type LogRow, type Store as PriceStore } from "../price/price";
import { parseRankSearch, type OfficialRank } from "./parse";

// 지금 공식경기 등급(넥슨 공식 랭킹 검색). 시세(src/lib/price)·코치헬퍼와 같은 방식: 누가 전적을 열면 그 구단주명 하나만 묻고
// DB에 1시간 캐시한다(랭킹은 1시간마다 갱신). 랭커 목록을 훑지 않는다.
// 서버 전체 요청 간격·하루 상한(시세와 같은 순번), 전역 중지 확인, 모든 요청 로그, 같은 이름 동시 요청 합치기.
// 서버는 기다리지 않는다: 차례가 아니면 "받는 중"(wait)으로 바로 답하고 화면이 다시 묻는다. 막히면 자동 재시도·우회하지 않는다.

export const COLLECTOR = "site-rank";
export const TTL_MS = 3600_000;

/** ranked: false면 1만 위 밖. */
export type RankResult = { ok: true; ranked: true; data: OfficialRank } | { ok: true; ranked: false } | { ok: false; reason: string; wait?: true };

export interface Store extends Pick<PriceStore, "slot" | "casSlot" | "stopReason"> {
  /** data null은 "순위 밖"으로 받아 둔 것. */
  read(nickname: string): Promise<{ data: OfficialRank | null; fetchedAt: Date } | undefined>;
  write(nickname: string, data: OfficialRank | null): Promise<void>;
  setStop(reason: string): Promise<void>;
  lastFormatError(): Promise<Date | null>;
  log(e: LogRow): Promise<void>;
}
export interface Deps { store: Store; fetch: (url: string, init: RequestInit) => Promise<Response>; now: () => number }

/** 캐시 키. 넥슨 검색은 대소문자를 가리지 않는 것으로 본다. */
export const rankKey = (nickname: string) => nickname.trim().toLowerCase();
// 넥슨 구단주명은 12자 안팎. 제어 문자·빈 값은 묻지 않는다
export const validNickname = (s: unknown): s is string => typeof s === "string" && s.trim().length > 0 && s.length <= 30 && !/[\u0000-\u001f]/.test(s);

/** 넥슨에 보내는 요청. 랭킹 화면의 구단주 검색과 같다(이번 시즌, 1쪽). */
export function rankRequest(nickname: string): [string, RequestInit] {
  return [`${ORIGIN}/datacenter/rank_inner?rt=1vs1&n4seasonno=0&strCharacterName=${encodeURIComponent(nickname.trim())}&n4pageno=1`, {
    method: "GET",
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "User-Agent": USER_AGENT, "X-Requested-With": "XMLHttpRequest" },
  }];
}

const FAIL = "공식 랭킹을 불러오지 못했어요.";
const ok = (data: OfficialRank | null): RankResult => (data ? { ok: true, ranked: true, data } : { ok: true, ranked: false });

export function createRankService(d: Deps) {
  const inflight = new Map<string, Promise<RankResult>>();

  // 로그·중지 사유에 구단주명은 남기지 않는다
  async function fetchOne(nickname: string): Promise<RankResult> {
    if (await d.store.stopReason()) return { ok: false, reason: FAIL };
    const fmt = await d.store.lastFormatError();
    if (fmt && d.now() - fmt.getTime() < FORMAT_PAUSE_MS) return { ok: false, reason: FAIL };
    const turn = await takeTurn(d.store, d.now);
    if (turn === "wait") return { ok: false, reason: "받는 중", wait: true };
    if (turn === "cap") return { ok: false, reason: FAIL };

    const t0 = d.now();
    let status: number, body: string;
    try {
      const res = await d.fetch(...rankRequest(nickname));
      status = res.status;
      body = await res.text();
    } catch (e) {
      const timeout = (e as Error).name === "TimeoutError";
      await d.store.log({ spid: null, status: null, bytes: null, ms: null, result: timeout ? "slow" : "error", detail: (e as Error).message });
      if (timeout) await d.store.setStop(`랭킹 검색: ${TIMEOUT_MS / 1000}초 안에 응답 없음`);
      return { ok: false, reason: FAIL };
    }
    const ms = d.now() - t0, bytes = Buffer.byteLength(body);
    const block = blockReason(status, body);
    if (block) {
      await d.store.log({ spid: null, status, bytes, ms, result: "block", detail: block });
      await d.store.setStop(`랭킹 검색: ${block}`);
      return { ok: false, reason: FAIL };
    }
    let data: OfficialRank | null;
    try {
      data = parseRankSearch(body, nickname);
    } catch (e) {
      if (!(e instanceof FormatError)) throw e;
      await d.store.log({ spid: null, status, bytes, ms, result: "format", detail: e.message });
      return { ok: false, reason: FAIL };
    }
    await d.store.log({ spid: null, status, bytes, ms, result: "ok", detail: data ? `${data.rank}위` : "순위 밖" });
    await d.store.write(rankKey(nickname), data);
    return ok(data);
  }

  /** 1시간 안 캐시면 그것, 아니면 차례가 될 때 넥슨에 묻는다. 같은 이름 동시 요청은 한 번만. */
  async function get(nickname: string): Promise<RankResult> {
    if (!validNickname(nickname)) return { ok: false, reason: FAIL };
    const k = rankKey(nickname);
    const hit = await d.store.read(k);
    if (hit && d.now() - hit.fetchedAt.getTime() < TTL_MS) return ok(hit.data);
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
      const r = (await db.query("select division, rank, points, fetched_at from official_rank where nickname = $1", [nickname])).rows[0];
      if (!r) return undefined;
      const data = r.rank === null ? null : { division: r.division === null ? null : Number(r.division), rank: Number(r.rank), points: Number(r.points) };
      return { data, fetchedAt: new Date(ms(r.fetched_at)) };
    },
    async write(nickname, data) {
      await db.query(
        `insert into official_rank (nickname, division, rank, points, fetched_at) values ($1, $2, $3, $4, now())
         on conflict (nickname) do update set division = excluded.division, rank = excluded.rank, points = excluded.points, fetched_at = now()`,
        [nickname, data?.division ?? null, data?.rank ?? null, data?.points ?? null],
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
