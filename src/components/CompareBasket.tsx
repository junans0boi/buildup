"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { compareHref, MAX_COMPARE, noColors, type CompareSlot } from "@/lib/player/compare";

/** 비교함: 담은 카드(spid·강화)를 브라우저에 기억한다. 넘치면 오래된 카드부터 뺀다. */
const KEY = "buildup.compare";
const EVENT = "buildup-compare";
type Item = { spid: number; lv: number };

const read = (): string => {
  try { return localStorage.getItem(KEY) ?? "[]"; } catch { return "[]"; }
};
const parse = (raw: string): Item[] => {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => Number.isInteger(x?.spid) && Number.isInteger(x?.lv)).slice(-MAX_COMPARE) : [];
  } catch { return []; }
};
const write = (items: Item[]) => {
  try { localStorage.setItem(KEY, JSON.stringify(items.slice(-MAX_COMPARE))); } catch { /* 저장 못 하면 이번 화면만 */ }
  window.dispatchEvent(new Event(EVENT));
};
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); };
};

export function useBasket(): Item[] {
  return parse(useSyncExternalStore(subscribe, read, () => "[]"));
}
export const basketHref = (items: Item[]) =>
  compareHref(items.map((x): CompareSlot => ({ spid: x.spid, lv: x.lv, adapt: 1, pos: null, tc: noColors() })));
export const setBasket = (items: Item[]) => write(items);

/** 담기/빼기 토글. */
export function AddToCompare({ spid, lv = 1, className = "btn", compact }: { spid: number; lv?: number; className?: string; compact?: boolean }) {
  const items = useBasket();
  const on = items.some((x) => x.spid === spid);
  const toggle = () => write(on ? items.filter((x) => x.spid !== spid) : [...items, { spid, lv }]);
  return (
    <button type="button" className={className} aria-pressed={on} onClick={toggle}>
      {on ? (compact ? "담음" : "비교함에서 빼기") : compact ? "비교 담기" : "비교에 추가"}
    </button>
  );
}

/** 담은 카드 수와 비교 화면 링크. 비었으면 아무것도 안 그린다. */
export function CompareTray({ className = "" }: { className?: string }) {
  const items = useBasket();
  if (items.length === 0) return null;
  return (
    <p className={className} role="status">
      비교함 <b className="num">{items.length}</b>/{MAX_COMPARE}장{" "}
      <Link href={basketHref(items)} className="font-bold text-amber underline underline-offset-4">{items.length > 1 ? "나란히 비교하기" : "비교 화면 열기"}</Link>
      {" · "}
      <button type="button" className="underline underline-offset-4 mute min-h-[44px]" onClick={() => write([])}>비우기</button>
      {items.length === MAX_COMPARE && <span className="mute"> · 더 담으면 먼저 담은 카드가 빠져요.</span>}
    </p>
  );
}
