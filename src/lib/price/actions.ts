"use server";

import { sharedPool } from "@/db/pool";
import { createPriceService, pgStore } from "./price";

/** 화면에 넘기는 시세. wait면 아직 받는 중이라 잠시 뒤 다시 묻는다. */
export type PriceView = { price: number; fetchedAt: string } | { price: null; reason: string; wait?: true };

const g = globalThis as { __buildupPrice?: ReturnType<typeof createPriceService> };
const service = () =>
  (g.__buildupPrice ??= createPriceService({ store: pgStore(sharedPool()), fetch: (url, init) => fetch(url, init), now: () => Date.now() }));

/** 화면 하나의 시세를 한 번에. 키는 "spid.강화". 오늘 받은 캐시는 바로, 없는 것은 차례가 되는 만큼만 데이터센터에 묻는다. */
export async function pricesOf(keys: [number, number][]): Promise<Record<string, PriceView>> {
  if (!Array.isArray(keys)) return {};
  const pairs = keys.filter((k): k is [number, number] => Array.isArray(k) && k.length === 2);
  try {
    const m = await service().getPrices(pairs);
    return Object.fromEntries([...m].map(([k, v]) => [k, v.price === null ? { price: null, reason: v.reason, ...(v.wait ? { wait: true as const } : {}) } : { price: v.price, fetchedAt: v.fetchedAt.toISOString() }]));
  } catch {
    return Object.fromEntries(pairs.map(([s, gr]) => [`${s}.${gr}`, { price: null, reason: "시세를 불러오지 못했어요." }]));
  }
}

/** 오늘 받은 캐시만. 데이터센터에 묻지 않는다(선수 검색 목록용). 캐시에 없는 키는 결과에서 빠진다. */
export async function cachedPricesOf(keys: [number, number][]): Promise<Record<string, PriceView>> {
  if (!Array.isArray(keys)) return {};
  const pairs = keys.filter((k): k is [number, number] => Array.isArray(k) && k.length === 2 && k.every(Number.isInteger)).slice(0, 60);
  try {
    const m = await service().cached(pairs);
    return Object.fromEntries([...m].map(([k, v]) => [k, v.price === null ? { price: null, reason: v.reason } : { price: v.price, fetchedAt: v.fetchedAt.toISOString() }]));
  } catch {
    return {};
  }
}
