"use client";

import { useState } from "react";
import { Term } from "@/components/Term";
import { FEE_GRADES, sellFee } from "@/lib/enhance/fee";

const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
const inputCls = "mt-1 w-full h-11 px-3 border-2 border-line bg-white font-semibold num text-base";

export function FeeCalculator() {
  const [sell, setSell] = useState(3420);
  const [rate, setRate] = useState(40);
  const [coupon, setCoupon] = useState(false);
  const r = sellFee(Math.max(0, sell), rate, coupon ? 50 : 0);

  return (
    <section className="panel p-6" aria-labelledby="h-fee">
      <h2 id="h-fee" className="panel-head text-lg">4. <Term name="수수료" /> 계산기 <span className="text-sm text-warn">비공식</span></h2>
      <p className="mt-2 text-xl font-extrabold" aria-live="polite">
        {fmt(sell)} BP에 팔면 <span className="num text-lime-ink">{fmt(r.receive)} BP</span>을 받아요.
      </p>
      <p className="text-[15px] text-muted">
        수수료는 {+(r.rate * 100).toFixed(1)}%인 {fmt(r.fee)} BP예요. 쉽게 말해 100을 팔면 {+(100 - r.rate * 100).toFixed(1)}만 내 손에 들어와요.
      </p>
      <div className="mt-4 grid sm:grid-cols-3 gap-4">
        <label className="block">
          <span className="font-semibold">팔 값 (BP)</span>
          <input type="number" min={0} step={1} value={sell} onChange={(e) => setSell(+e.target.value || 0)} className={inputCls} />
        </label>
        <label className="block">
          <span className="font-semibold">수수료 구분</span>
          <select className={inputCls} value={rate} onChange={(e) => setRate(+e.target.value)}>
            {FEE_GRADES.map((g) => <option key={g.id} value={g.rate}>{g.label} {g.rate}%</option>)}
          </select>
        </label>
        <label className="flex items-center gap-3 sm:pt-7 min-h-[44px]">
          <input type="checkbox" className="w-5 h-5" checked={coupon} onChange={(e) => setCoupon(e.target.checked)} />
          <span className="font-semibold">수수료 쿠폰 50% 할인</span>
        </label>
      </div>
      <p className="mt-3 text-[15px] text-muted">
        수수료율과 쿠폰은 다른 사이트 화면을 보고 적은 값이라 넥슨 공식 확인 전(비공식)이에요. 쿠폰이 수수료율을 깎는 방식과 소수점 처리(수수료 버림)도 가정이에요.
      </p>
    </section>
  );
}
