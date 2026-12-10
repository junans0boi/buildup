"use client";

import { useEffect, useRef, useState } from "react";
import { cachedPrices, priceOf, type PriceView } from "@/lib/price/actions";
import { PRICE_SOURCE } from "@/lib/price/parse";

/** 없는 키는 받는 중. */
export type PriceMap = Record<string, PriceView>;
export const priceKey = (spid: number, grade: number) => `${spid}.${grade}`;
export const LOADING: PriceView = { price: null, reason: "받는 중" };

/**
 * 화면에 놓인 카드들의 시세. 캐시에 있는 것을 먼저 한 번에 보여 주고, 나머지는 한 장씩 순서대로 묻는다.
 * 한 번 실패한 카드는 다시 묻지 않는다(차단 뒤 자동 재시도 금지). 새로 고치면 다시 묻는다.
 */
export function usePrices(keys: [number, number][]): PriceMap {
  const [map, setMap] = useState<PriceMap>({});
  const asked = useRef(new Set<string>());
  const sig = [...new Set(keys.map(([s, g]) => priceKey(s, g)))].sort().join(",");
  useEffect(() => {
    const todo = sig.split(",").filter((k) => k && !asked.current.has(k));
    if (!todo.length) return;
    for (const k of todo) asked.current.add(k);
    const pairs = todo.map((k) => k.split(".").map(Number) as [number, number]);
    (async () => {
      const hit = await cachedPrices(pairs).catch((): PriceMap => ({}));
      setMap((m) => ({ ...m, ...hit }));
      for (const [s, g] of pairs) {
        if (hit[priceKey(s, g)]) continue;
        const r = await priceOf(s, g).catch((): PriceView => ({ price: null, reason: "시세를 불러오지 못했어요." }));
        setMap((m) => ({ ...m, [priceKey(s, g)]: r }));
      }
    })();
  }, [sig]);
  return map;
}

const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" });

/** 출처와 받은 시각 한 줄. 여러 장이면 가장 오래된 시각. */
export function PriceSource({ views, className = "" }: { views: PriceView[]; className?: string }) {
  const times = views.flatMap((v) => (v.price !== null ? [v.fetchedAt] : [])).sort();
  return <p className={className}>출처: {PRICE_SOURCE}{times.length > 0 && <> · {when(times[0])} 받음</>}</p>;
}
