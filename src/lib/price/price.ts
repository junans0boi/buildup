import { ORIGIN, TIMEOUT_MS, USER_AGENT, type Db } from "../datacenter/collect";
import { blockReason, FormatError } from "../datacenter/parse";
import { SQL as DC } from "../datacenter/worker";
import { parsePriceGraph, PRICE_SOURCE } from "./parse";

// 선수 시세 공용 모듈. 방문자가 고른 카드·강화만 그때 데이터센터에서 받아 현재가만 DB에 캐시한다(전체 일괄 수집 없음).
// 데이터센터 시세는 하루 단위라 같은 카드·강화는 한국 날짜로 하루에 한 번만 묻는다.
// 지키는 것: 서버 전체 요청 간격과 하루 상한(DB로 조율), 차단이면 수집기와 같은 전역 중지 플래그, 모든 요청 로그,
// 같은 카드 동시 요청은 한 번만. 서버는 간격을 기다리지 않는다: 차례가 아니면 "받는 중"으로 바로 답하고 화면이 다시 묻는다.
// 막히면 시세 칸만 "시세 없음"이 되고 넥슨으로의 자동 재시도·우회는 하지 않는다.

export const COLLECTOR = "site-price";
export const GAP_MS = 2000;
export const DAILY_CAP = 500;
/** 한 번에 물을 수 있는 카드 수(선발 11 + 후보 7 + 여유). */
export const MAX_KEYS = 30;
/** 형식 오류가 나면 이 시간 동안 시세 요청을 쉰다(수집기 전역 중지는 켜지 않는다: 파서가 아직 추정이라). */
export const FORMAT_PAUSE_MS = 6 * 3600_000;
/** 일별 시세가 이만큼 그대로면 거래가 없는 카드로 본다. 데이터센터는 거래가 없어도 마지막 값을 계속 보여 준다. */
export const NO_TRADE_DAYS = 30;

export interface PriceOk { price: number; fetchedAt: Date; source: string }
/** wait: 넥슨 요청 차례가 아니라 아직 못 받음(화면이 잠시 뒤 다시 묻는다). all: 이 카드만이 아니라 지금 모든 카드가 같은 답. */
export interface PriceFail { price: null; reason: string; wait?: true; all?: true }
export type PriceResult = PriceOk | PriceFail;

export interface Slot { nextAt: number; day: string; n: number; ver: number }
export interface LogRow { spid: number | null; status: number | null; bytes: number | null; ms: number | null; result: "ok" | "block" | "format" | "slow" | "error"; detail: string }

/** DB에 하는 일. 운영은 pgStore, 테스트는 메모리 가짜. */
export interface Store {
  /** price 0은 "거래 없음"으로 받아 둔 것. */
  read(keys: [number, number][]): Promise<{ spid: number; grade: number; price: number; fetchedAt: Date }[]>;
  write(spid: number, grade: number, price: number): Promise<void>;
  /** 거래 제한 카드(클래스 이름에 "(제한)", 예: ICON TM(제한)). 데이터센터는 이런 카드에도 값을 주지만 사고팔 수 없다. */
  untradable(spids: number[]): Promise<Set<number>>;
  /** 켜져 있는 전역 중지 사유. 없으면 null. */
  stopReason(): Promise<string | null>;
  setStop(reason: string): Promise<void>;
  lastFormatError(): Promise<Date | null>;
  log(e: LogRow): Promise<void>;
  slot(): Promise<Slot>;
  /** ver가 그대로일 때만 고친다. 고쳤으면 true. */
  casSlot(ver: number, next: Omit<Slot, "ver">): Promise<boolean>;
}

export interface Deps { store: Store; fetch: (url: string, init: RequestInit) => Promise<Response>; now: () => number }

export const priceKey = (spid: number, grade: number) => `${spid}.${grade}`;
/** 한국 날짜(캐시와 하루 상한의 기준). */
export const kstDay = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
export const validKey = (spid: unknown, grade: unknown) =>
  Number.isInteger(spid) && (spid as number) > 0 && (spid as number) < 2 ** 31 && Number.isInteger(grade) && (grade as number) >= 1 && (grade as number) <= 13;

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

// 중지 사유(기기 이름·spid)는 방문자에게 보이지 않는다
const STOPPED: PriceFail = { price: null, reason: "데이터센터 요청을 잠시 멈췄어요.", all: true };
const NO_TRADE: PriceFail = { price: null, reason: `최근 ${NO_TRADE_DAYS}일 넘게 시세가 그대로예요(거래 없음).` };
const BOUND: PriceFail = { price: null, reason: "거래할 수 없는 카드라 시세가 없어요." };
const WAIT: PriceFail = { price: null, reason: "받는 중", wait: true, all: true };

/**
 * 지금 넥슨에 보낼 차례면 잡는다("ok"). 아니면 받는 중("wait")이거나 하루 상한("cap"). 기다리지 않는다.
 * 사이트에서 데이터센터로 보내는 요청(시세·코치헬퍼)이 이 순번 한 줄(price_fetch_slot)을 같이 쓴다.
 */
export async function takeTurn(store: Pick<Store, "slot" | "casSlot">, now: () => number): Promise<"ok" | "wait" | "cap"> {
  for (let i = 0; i < 5; i++) {
    const s = await store.slot();
    const t = now(), today = kstDay(t);
    const n = s.day === today ? s.n : 0;
    if (n >= DAILY_CAP) return "cap";
    if (s.nextAt > t) return "wait";
    if (await store.casSlot(s.ver, { nextAt: t + GAP_MS, day: today, n: n + 1 })) return "ok";
  }
  return "wait";
}

export function createPriceService(d: Deps) {
  const inflight = new Map<string, Promise<PriceResult>>();

  /** 오늘(한국 날짜) 받은 캐시만. 넥슨에 묻지 않는다. */
  async function cached(keys: [number, number][]): Promise<Map<string, PriceResult>> {
    const ok = keys.filter(([s, g]) => validKey(s, g));
    const rows = ok.length ? await d.store.read(ok) : [];
    const today = kstDay(d.now());
    return new Map(rows.filter((r) => kstDay(r.fetchedAt.getTime()) === today).map((r) => [priceKey(r.spid, r.grade), r.price > 0 ? { price: r.price, fetchedAt: r.fetchedAt, source: PRICE_SOURCE } : NO_TRADE]));
  }

  async function reserve(): Promise<true | PriceFail> {
    const t = await takeTurn(d.store, d.now);
    return t === "ok" ? true : t === "cap" ? { price: null, reason: `오늘 데이터센터 요청 상한(${DAILY_CAP}회)에 닿았어요. 내일 다시 받아요.`, all: true } : WAIT;
  }

  async function fetchOne(spid: number, grade: number): Promise<PriceResult> {
    if (await d.store.stopReason()) return STOPPED;
    const fmt = await d.store.lastFormatError();
    if (fmt && d.now() - fmt.getTime() < FORMAT_PAUSE_MS) return { price: null, reason: "데이터센터 시세 형식이 달라 잠시 쉬고 있어요.", all: true };
    const turn = await reserve();
    if (turn !== true) return turn;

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
    const flat = g.price !== null && g.flatDays >= NO_TRADE_DAYS;
    await d.store.log({ spid, status, bytes, ms, result: "ok", detail: g.price === null ? `${detail} 현재가 없음` : flat ? `${detail} ${g.flatDays}일 변동 없음(${g.price})` : detail });
    // 현재가 0은 거래 없음이거나 데이터센터 일시 오류라 캐시하지 않는다
    if (g.price === null) return { price: null, reason: "거래된 시세가 없어요." };
    if (flat) {
      await d.store.write(spid, grade, 0); // 0 = 거래 없음. 오늘은 다시 묻지 않는다
      return NO_TRADE;
    }
    await d.store.write(spid, grade, g.price);
    return { price: g.price, fetchedAt: new Date(d.now()), source: PRICE_SOURCE };
  }

  /** 캐시에 없는 한 장. 같은 카드를 동시에 물으면 한 번만 보낸다. */
  function fetchShared(spid: number, grade: number): Promise<PriceResult> {
    const k = priceKey(spid, grade);
    let p = inflight.get(k);
    if (!p) {
      // shortcut: 한 프로세스 안에서만 합친다. 서버를 여러 대로 늘리면 DB 잠금으로 바꾼다.
      p = fetchOne(spid, grade).finally(() => inflight.delete(k));
      inflight.set(k, p);
    }
    return p;
  }

  /**
   * 여러 장을 한 번에. 오늘 캐시는 바로, 없는 것은 차례가 되는 만큼만 넥슨에 묻고 나머지는 "받는 중"(wait).
   * 한 장이 받는 중·중지·상한이면 뒤 카드도 같은 답이라 DB를 더 보지 않는다.
   */
  async function getPrices(keys: [number, number][]): Promise<Map<string, PriceResult>> {
    const uniq = [...new Map(keys.slice(0, MAX_KEYS).map((k) => [priceKey(...k), k])).values()];
    const out = new Map<string, PriceResult>(uniq.filter((k) => !validKey(...k)).map((k) => [priceKey(...k), { price: null, reason: "잘못된 카드나 강화예요." }]));
    const valid = uniq.filter((k) => validKey(...k));
    const bound = valid.length ? await d.store.untradable([...new Set(valid.map((k) => k[0]))]) : new Set<number>();
    for (const k of valid) if (bound.has(k[0])) out.set(priceKey(...k), BOUND);
    const ok = valid.filter((k) => !bound.has(k[0]));
    const hit = await cached(ok);
    let rest: PriceFail | null = null;
    for (const [s, g] of ok) {
      const k = priceKey(s, g);
      if (hit.has(k)) { out.set(k, hit.get(k)!); continue; }
      if (rest) { out.set(k, rest); continue; }
      const r = await fetchShared(s, g);
      out.set(k, r);
      if (r.price === null && r.all) rest = r;
    }
    return out;
  }

  /** 한 장. getPrices와 같다. */
  const getPrice = async (spid: number, grade: number) => (await getPrices([[spid, grade]])).get(priceKey(spid, grade))!;

  return { getPrice, getPrices, cached };
}

const ms = (v: unknown) => (v instanceof Date ? v.getTime() : new Date(v as string).getTime());

export function pgStore(db: Db): Store {
  return {
    async read(keys) {
      const { rows } = await db.query(
        `select p.spid, p.grade, p.price, p.fetched_at from player_price p
         join unnest($1::int[], $2::int[]) as k(spid, grade) on k.spid = p.spid and k.grade = p.grade`,
        [keys.map((k) => k[0]), keys.map((k) => k[1])],
      );
      return rows.map((r) => ({ spid: Number(r.spid), grade: Number(r.grade), price: Number(r.price), fetchedAt: new Date(ms(r.fetched_at)) }));
    },
    async untradable(spids) {
      const { rows } = await db.query(
        "select p.spid from meta_player p join meta_class c on c.id = p.class_id where p.spid = any($1::int[]) and c.name like '%(제한)%'",
        [spids],
      );
      return new Set(rows.map((r) => Number(r.spid)));
    },
    async write(spid, grade, price) {
      await db.query(
        `insert into player_price (spid, grade, price, fetched_at) values ($1, $2, $3, now())
         on conflict (spid, grade) do update set price = excluded.price, fetched_at = now()`,
        [spid, grade, price],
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
