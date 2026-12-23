import { ORIGIN, TIMEOUT_MS, USER_AGENT, type Db } from "../datacenter/collect";
import { blockReason, FormatError } from "../datacenter/parse";
import { SQL as DC } from "../datacenter/worker";
import { FORMAT_PAUSE_MS, kstDay, pgStore as pricePgStore, takeTurn, type LogRow, type Store as PriceStore } from "../price/price";
import { parseCoachHelper, type CoachHelper } from "./parse";

// 코치헬퍼 공용 모듈. 시세(src/lib/price)와 같은 방식: 방문자가 고른 선수·자리만 그때 묻고 DB에 하루 캐시한다.
// 서버 전체 요청 간격·하루 상한(시세와 같은 순번), 전역 중지 확인, 모든 요청 로그, 같은 키 동시 요청 합치기.
// 서버는 기다리지 않는다: 차례가 아니면 "받는 중"(wait)으로 바로 답하고 화면이 다시 묻는다. 막히면 자동 재시도·우회하지 않는다.

export const COLLECTOR = "site-coachhelper";

export type CoachResult = { ok: true; data: CoachHelper } | { ok: false; reason: string; wait?: true };

export interface Store extends Pick<PriceStore, "slot" | "casSlot" | "stopReason"> {
  read(spid: number, position: number): Promise<{ data: CoachHelper; fetchedAt: Date } | null>;
  write(spid: number, position: number, data: CoachHelper): Promise<void>;
  setStop(reason: string): Promise<void>;
  lastFormatError(): Promise<Date | null>;
  log(e: LogRow): Promise<void>;
}
export interface Deps { store: Store; fetch: (url: string, init: RequestInit) => Promise<Response>; now: () => number }

/** 코치헬퍼 기준일. 매일 10:00(한국 시각)에 바뀐다. */
export const helperDay = (ms: number) => kstDay(ms - 10 * 3600_000);

/** 넥슨에 보내는 요청. 화면 스크립트처럼 폼 인코딩(axios + qs.stringify), X-Requested-With. spid 0이면 포지션. */
export function coachRequest(spid: number, position: number): [string, RequestInit] {
  const body = spid ? `n8SpId=${spid}&n4PositionNo=${position}` : `n4PositionNo=${position}`;
  return [ORIGIN + (spid ? "/datacenter/CoachHelperRecommendCoachListForPlayer" : "/datacenter/CoachHelperRecommendCoachList"), {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" },
    body,
  }];
}

const FAIL = "넥슨 코치헬퍼를 불러오지 못했어요.";
export const validCoachKey = (spid: number, position: number) =>
  Number.isInteger(spid) && spid >= 0 && spid < 2 ** 31 && Number.isInteger(position) && position >= 0 && position <= 27;

export function createCoachService(d: Deps) {
  const inflight = new Map<string, Promise<CoachResult>>();

  async function fetchOne(spid: number, position: number): Promise<CoachResult> {
    if (await d.store.stopReason()) return { ok: false, reason: FAIL };
    const fmt = await d.store.lastFormatError();
    if (fmt && d.now() - fmt.getTime() < FORMAT_PAUSE_MS) return { ok: false, reason: FAIL };
    const turn = await takeTurn(d.store, d.now);
    if (turn === "wait") return { ok: false, reason: "받는 중", wait: true };
    if (turn === "cap") return { ok: false, reason: FAIL };

    const detail = `${spid ? "선수" : "포지션"} ${position}`;
    const t0 = d.now();
    let status: number, body: string;
    try {
      const res = await d.fetch(...coachRequest(spid, position));
      status = res.status;
      body = await res.text();
    } catch (e) {
      const timeout = (e as Error).name === "TimeoutError";
      await d.store.log({ spid, status: null, bytes: null, ms: null, result: timeout ? "slow" : "error", detail: `${detail} ${(e as Error).message}` });
      if (timeout) await d.store.setStop(`코치헬퍼 ${detail}: ${TIMEOUT_MS / 1000}초 안에 응답 없음`);
      return { ok: false, reason: FAIL };
    }
    const ms = d.now() - t0, bytes = Buffer.byteLength(body);
    const block = blockReason(status, body);
    if (block && status >= 300 && status < 400) {
      // 리다이렉트는 요청 형식 문제일 수 있다. 분산 수집기 전체를 세우지 않고 코치헬퍼만 쉰다(format 로그 → FORMAT_PAUSE_MS).
      await d.store.log({ spid, status, bytes, ms, result: "format", detail: `${detail} ${block}` });
      return { ok: false, reason: FAIL };
    }
    if (block) {
      await d.store.log({ spid, status, bytes, ms, result: "block", detail: `${detail} ${block}` });
      await d.store.setStop(`코치헬퍼 ${detail}: ${block}`);
      return { ok: false, reason: FAIL };
    }
    let data: CoachHelper;
    try {
      data = parseCoachHelper(body, detail);
    } catch (e) {
      if (!(e instanceof FormatError)) throw e;
      await d.store.log({ spid, status, bytes, ms, result: "format", detail: `${e.message} 앞부분: ${body.slice(0, 200)}` });
      return { ok: false, reason: FAIL };
    }
    await d.store.log({ spid, status, bytes, ms, result: "ok", detail });
    await d.store.write(spid, position, data);
    return { ok: true, data };
  }

  /** 오늘(10시 기준) 캐시가 있으면 그것, 없으면 차례가 될 때 넥슨에 묻는다. 같은 키 동시 요청은 한 번만. */
  async function get(spid: number, position: number): Promise<CoachResult> {
    if (!validCoachKey(spid, position)) return { ok: false, reason: FAIL };
    const hit = await d.store.read(spid, position);
    if (hit && helperDay(hit.fetchedAt.getTime()) === helperDay(d.now())) return { ok: true, data: hit.data };
    const k = `${spid}.${position}`;
    let p = inflight.get(k);
    if (!p) {
      // shortcut: 한 프로세스 안에서만 합친다. 서버를 여러 대로 늘리면 DB 잠금으로 바꾼다.
      p = fetchOne(spid, position).finally(() => inflight.delete(k));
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
    async read(spid, position) {
      const r = (await db.query("select data, fetched_at from coach_helper where spid = $1 and position = $2", [spid, position])).rows[0];
      return r ? { data: r.data as CoachHelper, fetchedAt: new Date(ms(r.fetched_at)) } : null;
    },
    async write(spid, position, data) {
      await db.query(
        `insert into coach_helper (spid, position, data, fetched_at) values ($1, $2, $3, now())
         on conflict (spid, position) do update set data = excluded.data, fetched_at = now()`,
        [spid, position, JSON.stringify(data)],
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
