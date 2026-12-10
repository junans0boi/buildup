"use client";

import { useState } from "react";
import { Term } from "@/components/Term";
import { COUPONS, DISCOUNTS, sellFee } from "@/lib/enhance/fee";
import { bp, josa } from "@/lib/format";
import { BpInput } from "./BpInput";

const inputCls = "mt-1 w-full h-11 px-3 border-2 border-line bg-white font-semibold num text-base";

export function FeeCalculator() {
  const [sell, setSell] = useState<number | null>(100_000_000);
  const [pcbang, setPcbang] = useState(false);
  const [top, setTop] = useState(false);
  const [coupon, setCoupon] = useState(0);
  const r = sellFee(sell ?? 0, { pcbang, top, coupon });

  return (
    <section id="fee" className="panel p-6 scroll-mt-20" aria-labelledby="h-fee">
      <h2 id="h-fee" className="panel-head text-lg">4. <Term name="수수료" /> 계산기 <span className="text-sm text-warn">비공식</span></h2>
      <p className="mt-2 text-xl font-extrabold" aria-live="polite">
        {sell === null ? (
          "팔 값을 넣으면 받는 돈을 알려 드려요."
        ) : (
          <>{bp(sell)}에 팔면 <span className="num text-lime-ink">{josa(bp(r.receive), "을/를")}</span> 받아요.</>
        )}
      </p>
      <p className="text-[15px] text-muted">
        수수료는 {+(r.rate * 100).toFixed(1)}%인 {josa(bp(r.fee), "이에요/예요")}. 쉽게 말해 100을 팔면 {+(100 - r.rate * 100).toFixed(1)}만 내 손에 들어와요.{sell !== null && ` 받는 돈을 끝자리까지 쓰면 ${r.receive.toLocaleString("ko-KR")} BP예요.`}
      </p>
      <div className="mt-4 grid sm:grid-cols-2 gap-4">
        <BpInput label="팔 값 (BP)" initial="1억" onChange={setSell} />
        <label className="block">
          <span className="font-semibold">수수료 쿠폰</span>
          <select className={inputCls} value={coupon} onChange={(e) => setCoupon(+e.target.value)}>
            {COUPONS.map((c) => <option key={c} value={c}>{c === 0 ? "없음" : `${c}% 할인`}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-3 min-h-[44px]">
          <input type="checkbox" className="w-5 h-5" checked={pcbang} onChange={(e) => setPcbang(e.target.checked)} />
          <span className="font-semibold">프리미엄 PC방 ({DISCOUNTS.pcbang}% 할인)</span>
        </label>
        <label className="flex items-center gap-3 min-h-[44px]">
          <input type="checkbox" className="w-5 h-5" checked={top} onChange={(e) => setTop(e.target.checked)} />
          <span className="font-semibold">TOP CLASS ({DISCOUNTS.top}% 할인)</span>
        </label>
      </div>
      <p className="mt-3 text-[15px] text-muted">
        기본 수수료 40%에서 PC방·TOP CLASS·쿠폰 할인을 더해서 빼요. 넥슨 공지를 아직 찾지 못해 비공식이에요. 할인을 더하는 방식과 소수점 처리(수수료 버림)도 가정이에요.
      </p>
    </section>
  );
}
