"use client";

import { createContext, useContext } from "react";
import { LOADING, priceKey, priceLabel, PriceSource, usePrices, type PriceMap } from "@/components/Price";
import { bigNum } from "@/lib/format";

/** 경기장 선발 11명의 강화 단계 시세. 스쿼드메이커와 같은 usePrices로 한 번에 받는다. */
const Ctx = createContext<{ keys: [number, number][]; map: PriceMap }>({ keys: [], map: {} });

export function PitchPrices({ keys, children }: { keys: [number, number][]; children: React.ReactNode }) {
  const map = usePrices(keys);
  return <Ctx.Provider value={{ keys, map }}>{children}</Ctx.Provider>;
}

/** 카드 이름 아래 시세 배지. */
export function SlotPrice({ spid, grade }: { spid: number; grade: number }) {
  const v = useContext(Ctx).map[priceKey(spid, grade)] ?? LOADING;
  return <span className={`rc-price ${v.price === null ? "no" : ""}`} title={v.price === null ? `${grade}강 시세 없음: ${v.reason}` : `${grade}강 시세 ${bigNum(v.price)} BP`}>{priceLabel(v)}</span>;
}

/** 구단 가치(선발 시세 합). 시세 없는 카드는 빼고 몇 명 빠졌는지 적는다. */
export function SquadValue() {
  const { keys, map } = useContext(Ctx);
  const views = keys.map(([s, g]) => map[priceKey(s, g)] ?? LOADING);
  const known = views.flatMap((v) => (v.price !== null ? [v.price] : []));
  const waiting = views.filter((v) => v.price === null && v.wait).length;
  const missing = views.length - known.length;
  return (
    <div className="rc-value">
      <p>
        <span className="text-mute">구단 가치</span> <b className="num text-amber">{known.length ? bigNum(known.reduce((a, b) => a + b, 0)) : "–"}</b> <span className="text-mute">BP</span>
        {missing > 0 && <small className="text-mute"> · {waiting ? `받는 중 ${waiting}명` : `시세 없는 ${missing}명 빠짐`}</small>}
      </p>
      {known.length > 0 && <PriceSource views={views} className="text-[13px] text-mute" />}
    </div>
  );
}
