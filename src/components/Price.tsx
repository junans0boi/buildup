"use client";

import { useEffect, useRef, useState } from "react";
import { pricesOf, type PriceView } from "@/lib/price/actions";
import { bigNum } from "@/lib/format";
import { PRICE_SOURCE } from "@/lib/price/parse";

/** 없는 키는 받는 중. */
export type PriceMap = Record<string, PriceView>;
export const priceKey = (spid: number, grade: number) => `${spid}.${grade}`;
export const LOADING: PriceView = { price: null, reason: "받는 중", wait: true };
/** 카드 이름 아래 시세 배지. 거래가 없는 카드는 "거래 없음", 그 밖에 못 받은 값은 "–". */
export const priceLabel = (v: PriceView) => (v.price !== null ? bigNum(v.price) : v.wait ? "…" : /거래 없음|거래된 시세가 없/.test(v.reason) ? "거래 없음" : "–");
const AGAIN_MS = 2500;
const MAX_ROUNDS = 40;

/**
 * 화면에 놓인 카드들의 시세. 서버에 한 번에 묻고, 아직 받는 중(wait)인 카드만 잠시 뒤 다시 묻는다.
 * 실패한 카드는 다시 묻지 않는다(차단 뒤 자동 재시도 금지). 새로 고치면 다시 묻는다.
 * 서버 액션은 한 번에 하나씩 차례로 돈다: 시세 요청이 길면 같은 화면의 다른 액션이 그 뒤에 선다.
 */
export function usePrices(keys: [number, number][], initial: PriceMap = {}): PriceMap {
  // initial = 서버가 첫 화면에 같이 내려 준 오늘 캐시. 다시 묻지 않는다
  const [map, setMap] = useState<PriceMap>(initial);
  const asked = useRef(new Set(Object.keys(initial)));
  const sig = [...new Set(keys.map(([s, g]) => priceKey(s, g)))].sort().join(",");
  useEffect(() => {
    const todo = sig.split(",").filter((k) => k && !asked.current.has(k));
    if (!todo.length) return;
    const seen = asked.current;
    for (const k of todo) seen.add(k);
    // 이 실행에서 아직 답을 못 받은 카드. 화면이 바뀌어 이 실행을 끝내면 다음 실행이 다시 묻도록 돌려놓는다
    const left = new Set(todo);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async (round: number) => {
      const ks = [...left];
      const r = await pricesOf(ks.map((k) => k.split(".").map(Number) as [number, number])).catch((): PriceMap => ({}));
      if (!left.size) return; // 그사이 끝남
      setMap((m) => ({ ...m, ...r }));
      for (const k of ks) if (r[k] && !(r[k].price === null && r[k].wait)) left.delete(k);
      if (!left.size) return;
      if (round >= MAX_ROUNDS) {
        const gave = [...left];
        left.clear();
        for (const k of gave) seen.delete(k);
        setMap((m) => ({ ...m, ...Object.fromEntries(gave.map((k) => [k, { price: null, reason: "시세 요청이 밀려 있어요. 잠시 뒤 다시 열어 주세요." }])) }));
        return;
      }
      timer = setTimeout(() => ask(round + 1), AGAIN_MS);
    };
    ask(1);
    return () => {
      clearTimeout(timer);
      for (const k of left) seen.delete(k);
      left.clear();
    };
  }, [sig]);
  return map;
}

const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" });

/** 출처와 받은 시각 한 줄. 여러 장이면 가장 오래된 시각. */
export function PriceSource({ views, className = "" }: { views: PriceView[]; className?: string }) {
  const times = views.flatMap((v) => (v.price !== null ? [v.fetchedAt] : [])).sort();
  return <p className={className}>출처: {PRICE_SOURCE}{times.length > 0 && <> · {when(times[0])} 받음</>}</p>;
}
