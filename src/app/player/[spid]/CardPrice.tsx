"use client";

import { Term } from "@/components/Term";
import { LOADING, priceKey, usePrices } from "@/components/Price";
import { bp } from "@/lib/format";

/** 지금 보는 카드·강화의 시세 한 칸. 페이지를 열 때 이 1건만 묻는다. */
export function CardPrice({ spid, lv }: { spid: number; lv: number }) {
  const v = usePrices([[spid, lv]])[priceKey(spid, lv)] ?? LOADING;
  return (
    <span>
      {lv}강 <Term name="BP" /> 시세{" "}
      {v.price !== null ? <b className="num">{bp(v.price)}</b> : <span className="mute">{v.wait ? "받는 중…" : `없음(${v.reason})`}</span>}
    </span>
  );
}
