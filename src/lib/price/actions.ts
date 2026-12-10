"use server";

import { sharedPool } from "@/db/pool";
import { createPriceService, pgStore, validKey } from "./price";

/** 화면에 넘기는 시세. 일별 시세는 화면에서 아직 안 써서 빼고 보낸다. */
export type PriceView = { price: number; fetchedAt: string } | { price: null; reason: string };

const g = globalThis as { __buildupPrice?: ReturnType<typeof createPriceService> };
const service = () =>
  (g.__buildupPrice ??= createPriceService({
    store: pgStore(sharedPool()),
    fetch: (url, init) => fetch(url, init),
    now: () => Date.now(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  }));

/** 캐시에 있는 것만 바로. 키는 "spid.강화". 넥슨에 묻지 않는다. */
export async function cachedPrices(keys: [number, number][]): Promise<Record<string, PriceView>> {
  if (!Array.isArray(keys)) return {};
  const ok = keys.slice(0, 40).filter((k) => Array.isArray(k) && validKey(k[0], k[1]));
  try {
    const m = await service().cached(ok);
    return Object.fromEntries([...m].map(([k, v]) => [k, { price: v.price, fetchedAt: v.fetchedAt.toISOString() }]));
  } catch {
    return {};
  }
}

/** 시세 한 장. 캐시가 없거나 오래됐으면 데이터센터에 묻는다. */
export async function priceOf(spid: number, grade: number): Promise<PriceView> {
  try {
    const r = await service().getPrice(spid, grade);
    return r.price === null ? r : { price: r.price, fetchedAt: r.fetchedAt.toISOString() };
  } catch {
    return { price: null, reason: "시세를 불러오지 못했어요." };
  }
}
