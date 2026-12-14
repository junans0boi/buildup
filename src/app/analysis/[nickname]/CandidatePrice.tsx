"use client";

import { useState } from "react";
import { LOADING, priceKey, usePrices } from "@/components/Price";
import { bp } from "@/lib/format";

/** 대체 후보 한 장의 시세. 눌렀을 때만 그 카드 하나를 묻는다(후보 전체를 한꺼번에 받지 않는다). */
export function CandidatePrice({ spid, grade }: { spid: number; grade: number }) {
  const [on, setOn] = useState(false);
  const prices = usePrices(on ? [[spid, grade]] : []);
  if (!on) return <button type="button" className="btn ghost min-h-11" onClick={() => setOn(true)}>{grade}강 시세 보기</button>;
  const v = prices[priceKey(spid, grade)] ?? LOADING;
  return (
    <p className="min-h-11 flex items-center" role="status">
      {grade}강 시세&nbsp;{v.price === null ? <span className="text-mute">{v.reason}</span> : <b className="num">{bp(v.price)}</b>}
    </p>
  );
}
