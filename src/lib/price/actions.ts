"use server";

import { sharedPool } from "@/db/pool";
import { createPriceService, MAX_KEYS, pgStore, type PriceResult } from "./price";
import { allow, clientIp, hasLeft, LIMIT_MESSAGE, spend } from "@/lib/ratelimit";

/** 화면에 넘기는 시세. wait면 아직 받는 중이라 잠시 뒤 다시 묻는다. */
export type PriceView = { price: number; fetchedAt: string } | { price: null; reason: string; wait?: true };

const g = globalThis as { __buildupPrice?: ReturnType<typeof createPriceService> };
const service = () =>
  (g.__buildupPrice ??= createPriceService({ store: pgStore(sharedPool()), fetch: (url, init) => fetch(url, init), now: () => Date.now() }));

const view = (v: PriceResult): PriceView =>
  v.price === null ? { price: null, reason: v.reason, ...(v.wait ? { wait: true as const } : {}) } : { price: v.price, fetchedAt: v.fetchedAt.toISOString() };

/** 오늘 받아 둔 캐시만(데이터센터에 묻지 않는다). 서버 화면이 첫 그림에 같이 내려 줄 때 쓴다. */
export async function cachedPrices(keys: [number, number][]): Promise<Record<string, PriceView>> {
  const pairs = Array.isArray(keys) ? keys.filter((k): k is [number, number] => Array.isArray(k) && k.length === 2).slice(0, 30) : [];
  return Object.fromEntries([...(await service().cached(pairs))].map(([k, v]) => [k, view(v)]));
}

/** 화면 하나의 시세를 한 번에. 키는 "spid.강화". 오늘 받은 캐시는 바로, 없는 것은 차례가 되는 만큼만 데이터센터에 묻는다. */
export async function pricesOf(keys: [number, number][]): Promise<Record<string, PriceView>> {
  if (!Array.isArray(keys)) return {};
  const pairs = keys.slice(0, MAX_KEYS).filter((k): k is [number, number] => Array.isArray(k) && k.length === 2);
  const ip = await clientIp();
  const busy = (reason: string, have: Map<string, PriceResult> = new Map()) =>
    Object.fromEntries(pairs.map(([s, gr]) => [`${s}.${gr}`, have.has(`${s}.${gr}`) ? view(have.get(`${s}.${gr}`)!) : { price: null, reason }]));
  if (!allow(ip, "price")) return busy(LIMIT_MESSAGE);
  // 오늘 새로 받을 몫을 다 쓴 사람은 받아 둔 것만 본다
  if (!hasLeft(ip, "priceFetch")) return busy("오늘 새로 받을 수 있는 시세를 다 봤어요. 내일 다시 받아요.", await service().cached(pairs));
  try {
    const t0 = Date.now();
    const m = await service().getPrices(pairs);
    spend(ip, "priceFetch", [...m.values()].filter((v) => v.price !== null && v.fetchedAt.getTime() >= t0).length);
    return Object.fromEntries([...m].map(([k, v]) => [k, view(v)]));
  } catch {
    return Object.fromEntries(pairs.map(([s, gr]) => [`${s}.${gr}`, { price: null, reason: "시세를 불러오지 못했어요." }]));
  }
}
