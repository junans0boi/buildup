import { ORIGIN, TIMEOUT_MS, USER_AGENT, type Db } from "../datacenter/collect";
import { blockReason, FormatError } from "../datacenter/parse";
import { SQL as DC } from "../datacenter/worker";
import { parsePriceGraph, PRICE_SOURCE } from "./parse";

// 선수 시세 공용 모듈. 방문자가 고른 카드·강화만 그때 데이터센터에서 받아 DB에 캐시한다(전체 일괄 수집 없음).
// 지키는 것: 서버 전체 요청 간격과 하루 상한(DB로 조율), 차단이면 수집기와 같은 전역 중지 플래그, 모든 요청 로그,
// 같은 카드 동시 요청은 한 번만. 막히면 시세 칸만 "시세 없음"이 되고 자동 재시도·우회는 하지 않는다.

export const COLLECTOR = "site-price";
export const TTL_MS = 6 * 3600_000;
export const GAP_MS = 2000;
export const DAILY_CAP = 500;
/** 앞 요청이 밀려 이보다 오래 기다려야 하면 이번엔 묻지 않는다. */
export const MAX_WAIT_MS = 15_000;
/** 형식 오류가 나면 이 시간 동안 시세 요청을 쉰다(수집기 전역 중지는 켜지 않는다: 파서가 아직 추정이라). */
export const FORMAT_PAUSE_MS = 6 * 3600_000;

export interface PriceOk { price: number; history?: [string, number][]; fetchedAt: Date; source: string }
export interface PriceFail { price: null; reason: string }
export type PriceResult = PriceOk | PriceFail;

export interface Slot { nextAt: number; day: string; n: number; ver: number }
export interface LogRow { spid: number; status: number | null; bytes: number | null; ms: number | null; result: "ok" | "block" | "format" | "slow" | "error"; detail: string }

/** DB에 하는 일. 운영은 pgStore, 테스트는 메모리 가짜. */
export interface Store {
  read(keys: [number, number][]): Promise<{ spid: number; grade: number; price: number; history: [string, number][] | null; fetchedAt: Date }[]>;
  write(spid: number, grade: number, price: number, history: [string, number][]): Promise<void>;
  /** 켜져 있는 전역 중지 사유. 없으면 null. */
  stopReason(): Promise<string | null>;
  setStop(reason: string): Promise<void>;
  lastFormatError(): Promise<Date | null>;
  log(e: LogRow): Promise<void>;
  slot(): Promise<Slot>;
  /** ver가 그대로일 때만 고친다. 고쳤으면 true. */
  casSlot(ver: number, next: Omit<Slot, "ver">): Promise<boolean>;
}

export interface Deps { store: Store; fetch: (url: string, init: RequestInit) => Promise<Response>; now: () => number; sleep: (ms: number) => Promise<void> }

const key = (spid: number, grade: number) => `${spid}.${grade}`;
/** 한국 날짜(하루 상한을 세는 기준). */
export const kstDay = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
export const validKey = (spid: unknown, grade: unknown) =>
  Number.isInteger(spid) && (spid as number) > 0 && (spid as number) < 1e10 && Number.isInteger(grade) && (grade as number) >= 1 && (grade as number) <= 13;

/** 넥슨에 보내는 요청 하나. probe도 같은 것을 쓴다. 본문은 참고 저장소와 같은 spid, n1strong(소문자). */
export function priceRequest(spid: number, grade: number): [string, RequestInit] {
  return [ORIGIN + "/datacenter/PlayerPriceGraph", {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" },
    body: `spid=${spid}&n1strong=${grade}`,
  }];
}

export function createPriceService(d: Deps) {
  const inflight = new Map<string, Promise<PriceResult>>();
  const fresh = (at: Date) => d.now() - at.getTime() < TTL_MS;

  /** 캐시에 있고 아직 신선한 것만. 넥슨에 묻지 않는다. */
  async function cached(keys: [number, number][]): Promise<Map<string, PriceOk>> {
    const ok = keys.filter(([s, g]) => validKey(s, g));
    const rows = ok.length ? await d.store.read(ok) : [];
    return new Map(rows.filter((r) => fresh(r.fetchedAt)).map((r) => [key(r.spid, r.grade), { price: r.price, history: r.history ?? undefined, fetchedAt: r.fetchedAt, source: PRICE_SOURCE }]));
  }

  /** 다음 요청 차례를 잡는다. 기다릴 ms, 또는 못 보내는 이유. */
  async function reserve(): Promise<number | string> {
    for (let i = 0; i < 5; i++) {
      const s = await d.store.slot();
      const now = d.now(), today = kstDay(now);
      const n = s.day === today ? s.n : 0;
      if (n >= DAILY_CAP) return `오늘 시세 요청 상한(${DAILY_CAP}회)에 닿았어요. 내일 다시 받아요.`;
      const at = Math.max(s.nextAt, now);
      if (at - now > MAX_WAIT_MS) return "시세 요청이 밀려 있어요. 잠시 뒤 다시 열어 주세요.";
      if (await d.store.casSlot(s.ver, { nextAt: at + GAP_MS, day: today, n: n + 1 })) return at - now;
    }
    return "시세 요청이 밀려 있어요. 잠시 뒤 다시 열어 주세요.";
  }

  async function fetchOne(spid: number, grade: number): Promise<PriceResult> {
    // 중지 사유(기기 이름·spid)는 방문자에게 보이지 않는다
    const STOPPED = { price: null, reason: "데이터센터 요청을 잠시 멈췄어요." } as const;
    if (await d.store.stopReason()) return STOPPED;
    const fmt = await d.store.lastFormatError();
    if (fmt && d.now() - fmt.getTime() < FORMAT_PAUSE_MS) return { price: null, reason: "데이터센터 시세 형식이 달라 잠시 쉬고 있어요." };
    const wait = await reserve();
    if (typeof wait === "string") return { price: null, reason: wait };
    if (wait > 0) await d.sleep(wait);
    // 기다리는 사이 다른 요청이 막혔을 수 있다
    if (await d.store.stopReason()) return STOPPED;

    const detail = `${grade}강`;
    const t0 = d.now();
    let status: number, body: string;
    try {
      const res = await d.fetch(...priceRequest(spid, grade));
      status = res.status;
      body = await res.text();
    } catch (e) {
      const timeout = (e as Error).name === "TimeoutError";
      await d.store.log({ spid, status: null, bytes: null, ms: null, result: timeout ? "slow" : "error", detail: `${detail} ${(e as Error).message}` });
      // 시간 초과는 수집기와 같이 차단 조짐으로 보고 모두 멈춘다
      if (timeout) await d.store.setStop(`시세 spid ${spid} ${detail}: ${TIMEOUT_MS / 1000}초 안에 응답 없음`);
      return { price: null, reason: timeout ? "데이터센터가 응답하지 않아요." : "데이터센터에 연결하지 못했어요." };
    }
    const ms = d.now() - t0, bytes = Buffer.byteLength(body);
    const block = blockReason(status, body);
    if (block) {
      await d.store.log({ spid, status, bytes, ms, result: "block", detail: `${detail} ${block}` });
      await d.store.setStop(`시세 spid ${spid} ${detail}: ${block}`);
      return { price: null, reason: "데이터센터가 요청을 막았어요(점검 중일 수 있어요)." };
    }
    let g;
    try {
      g = parsePriceGraph(body, spid, grade);
    } catch (e) {
      if (!(e instanceof FormatError)) throw e;
      await d.store.log({ spid, status, bytes, ms, result: "format", detail: e.message });
      return { price: null, reason: "데이터센터 시세 형식이 예상과 달라요." };
    }
    await d.store.log({ spid, status, bytes, ms, result: "ok", detail: g.price === null ? `${detail} 현재가 없음` : detail });
    // 현재가 0은 거래 없음이거나 데이터센터 일시 오류라 캐시하지 않는다
    if (g.price === null) return { price: null, reason: "거래된 시세가 없어요." };
    await d.store.write(spid, grade, g.price, g.history);
    return { price: g.price, history: g.history, fetchedAt: new Date(d.now()), source: PRICE_SOURCE };
  }

  /** 시세 한 장. 캐시가 신선하면 바로, 아니면 데이터센터에 묻는다. 같은 카드를 동시에 물으면 한 번만 보낸다. */
  async function getPrice(spid: number, grade: number): Promise<PriceResult> {
    if (!validKey(spid, grade)) return { price: null, reason: "잘못된 카드나 강화예요." };
    const k = key(spid, grade);
    const hit = (await cached([[spid, grade]])).get(k);
    if (hit) return hit;
    let p = inflight.get(k);
    if (!p) {
      // shortcut: 한 프로세스 안에서만 합친다. 서버를 여러 대로 늘리면 DB 잠금으로 바꾼다.
      p = fetchOne(spid, grade).finally(() => inflight.delete(k));
      inflight.set(k, p);
    }
    return p;
  }

  return { getPrice, cached };
}

const ms = (v: unknown) => (v instanceof Date ? v.getTime() : new Date(v as string).getTime());

export function pgStore(db: Db): Store {
  return {
    async read(keys) {
      const { rows } = await db.query(
        `select p.spid, p.grade, p.price, p.history, p.fetched_at from player_price p
         join unnest($1::int[], $2::int[]) as k(spid, grade) on k.spid = p.spid and k.grade = p.grade`,
        [keys.map((k) => k[0]), keys.map((k) => k[1])],
      );
      return rows.map((r) => ({ spid: Number(r.spid), grade: Number(r.grade), price: Number(r.price), history: (r.history as [string, number][] | null) ?? null, fetchedAt: new Date(ms(r.fetched_at)) }));
    },
    async write(spid, grade, price, history) {
      await db.query(
        `insert into player_price (spid, grade, price, history, fetched_at) values ($1, $2, $3, $4, now())
         on conflict (spid, grade) do update set price = excluded.price, history = excluded.history, fetched_at = now()`,
        [spid, grade, price, JSON.stringify(history)],
      );
    },
    async stopReason() {
      const r = (await db.query(DC.activeStop)).rows[0];
      return r ? `${r.collector}: ${r.reason}` : null;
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
    async slot() {
      const r = (await db.query("select next_at, day, n, ver from price_fetch_slot where id = 1")).rows[0];
      return { nextAt: ms(r.next_at), day: String(r.day), n: Number(r.n), ver: Number(r.ver) };
    },
    async casSlot(ver, s) {
      const { rows } = await db.query(
        "update price_fetch_slot set next_at = to_timestamp($2::double precision / 1000), day = $3, n = $4, ver = ver + 1 where id = 1 and ver = $1 returning ver",
        [ver, s.nextAt, s.day, s.n],
      );
      return rows.length === 1;
    },
  };
}
