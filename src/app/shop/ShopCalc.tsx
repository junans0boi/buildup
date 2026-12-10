"use client";

import { useState } from "react";
import { Term } from "@/components/Term";
import { CHECKED, PRODUCTS, SOURCE } from "@/lib/shop/data";
import { atLeastOnce, bySn, chanceAtLeast, expectedValue, floor, outcomes, perFc, type Values } from "@/lib/shop/model";

const EOK = 100_000_000;
const inputCls = "mt-1 w-full h-11 px-3 border-2 border-line bg-white font-semibold num text-base";
const num = (n: number, d = 0) => n.toLocaleString("ko-KR", { maximumFractionDigits: d });
const bp = (n: number) => (n >= EOK ? `${num(n / EOK, 2)}억 BP` : n >= 10_000 ? `${num(n / 10_000)}만 BP` : `${num(n)} BP`);
const pct = (p: number) => `${(p * 100).toLocaleString("ko-KR", { maximumSignificantDigits: 4 })}%`;

export function ShopCalc() {
  const [sel, setSel] = useState(PRODUCTS[0].sn);
  const [values, setValues] = useState<Values>({});
  const [prices, setPrices] = useState<Record<number, number>>({});
  const [n, setN] = useState(10);
  const [target, setTarget] = useState<Record<number, number>>({});

  const product = bySn(sel)!;
  const o = outcomes(product, values);
  const ev = expectedValue(o);
  const unknown = o.filter((x) => !x.known);
  const fc = prices[sel] ?? 0;
  const eff = perFc(ev, fc);
  const fl = floor(o);
  // 기본 목표는 가장 드문 줄(대개 최고 등급)
  const t = target[sel] ?? o.reduce((best, x, i) => (x.p < o[best].p ? i : best), 0);

  const ranked = PRODUCTS.map((p) => {
    const po = outcomes(p, values);
    return { p, ev: expectedValue(po), eff: perFc(expectedValue(po), prices[p.sn] ?? 0), known: po.every((x) => x.known) };
  })
    .filter((r) => r.eff !== null)
    .sort((a, b) => b.eff! - a.eff!);

  const setValue = (key: string, raw: string) =>
    setValues((v) => ({ ...v, [key]: raw === "" ? undefined : Math.max(0, +raw || 0) * EOK }));

  return (
    <>
      <div className="tipbox">
        <p>
          <span className="font-semibold">시세 연동 전이에요.</span> 확률은 넥슨 확률 공개 페이지 값(확인 {CHECKED})이고, 선수 카드의 BP 가치와 상품 가격(FC)은 직접 넣어야 해요. 넣지 않은 가치는 0으로 계산해요.
        </p>
      </div>

      <section className="panel p-6" aria-label="결론" aria-live="polite">
        <p className="text-xl sm:text-2xl font-extrabold leading-snug">
          {product.name} 1개를 열면 평균 <span className="num text-lime-ink">{bp(ev)}</span>어치가 나와요.
        </p>
        <p className="mt-2 text-[15px] text-muted">
          {eff !== null
            ? `쉽게 말해, FC 1개를 쓰면 평균 ${num(eff)} BP어치를 돌려받아요.`
            : "아래에 가격(FC)을 넣으면 FC 1개당 몇 BP인지 알려 드려요."}
          {unknown.length > 0 &&
            ` 가치를 모르는 결과 ${unknown.length}줄(확률 합 ${pct(unknown.reduce((s, x) => s + x.p, 0))})은 0으로 계산해서 실제보다 낮게 나와요.`}
        </p>
      </section>

      <section className="panel p-6" aria-labelledby="h-pick">
        <h2 id="h-pick" className="panel-head text-lg">1. 상품 고르기</h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {PRODUCTS.map((p) => (
            <li key={p.sn}>
              <button
                type="button"
                aria-pressed={p.sn === sel}
                onClick={() => setSel(p.sn)}
                className={`min-h-11 px-3 py-2 border-2 text-left font-semibold ${p.sn === sel ? "border-navy bg-navy text-white" : "border-line bg-white"}`}
              >
                <span className="text-[13px] opacity-70">{p.kind}</span> {p.name}
              </button>
            </li>
          ))}
        </ul>
        <label className="mt-4 block max-w-xs">
          <span className="font-semibold">이 상품 1개 가격 (FC)</span>
          <input
            type="number"
            min={0}
            step={100}
            placeholder="웹샵 가격을 넣어 주세요"
            value={prices[sel] ?? ""}
            onChange={(e) => setPrices((v) => ({ ...v, [sel]: Math.max(0, +e.target.value || 0) }))}
            className={inputCls}
          />
        </label>
        <p className="mt-2 text-[15px] text-muted">비밀 상점 상자는 코인으로 사요. 코인 수 × 코인 1개의 FC 가격을 넣어 주세요.</p>
      </section>

      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-8 items-start">
        <section className="panel p-6" aria-labelledby="h-table">
          <h2 id="h-table" className="panel-head text-lg">2. 확률표와 가치</h2>
          <p className="mt-1 text-[15px] text-muted">
            출처:{" "}
            <a href={SOURCE(sel)} target="_blank" rel="noreferrer" className="underline underline-offset-4">
              넥슨 확률 공개 페이지
            </a>
            . 같은 확률인 아이템은 한 줄로 묶었어요.
          </p>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {product.rows.map((r, i) => {
              const key = `${sel}:${i}`;
              const inner = r.ref !== undefined ? bySn(r.ref) : undefined;
              return (
                <li key={key} className="py-3">
                  <p className="font-semibold">
                    {r.item}{" "}
                    <span className="text-[15px] text-muted font-normal">
                      {r.count > 1 && `${r.count}장, 한 장당 ${pct(r.percent / 100)}, 합 `}
                      <span className="num">{pct(o[i].p)}</span>
                    </span>
                  </p>
                  {r.bp !== undefined ? (
                    <p className="text-[15px]">가치 <span className="num font-bold">{bp(r.bp)}</span> (정해진 BP)</p>
                  ) : inner ? (
                    <p className="text-[15px]">
                      안에 든 상품의 기댓값 <span className="num font-bold">{bp(o[i].v)}</span>
                      {!o[i].known && <span className="text-warn"> (아직 모르는 가치가 있어요)</span>}{" "}
                      <button type="button" onClick={() => setSel(inner.sn)} className="min-h-11 px-2 font-semibold underline underline-offset-4">
                        이 상품 열어 보기
                      </button>
                    </p>
                  ) : (
                    <label className="mt-1 flex items-center gap-2 text-[15px]">
                      {r.count > 1 ? "한 장 평균 가치" : "가치"}
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        value={values[key] === undefined ? "" : values[key]! / EOK}
                        onChange={(e) => setValue(key, e.target.value)}
                        placeholder="직접 입력"
                        aria-label={`${r.item} 가치 (억 BP)`}
                        className="w-32 h-11 px-3 border-2 border-line bg-white font-semibold num text-base"
                      />
                      억 BP
                    </label>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="panel p-6 space-y-5" aria-labelledby="h-odds">
          <h2 id="h-odds" className="panel-head text-lg">3. 운이 나쁘면, 좋으면</h2>
          <div>
            <p className="font-semibold">최소 보장</p>
            <p className="text-[15px]">
              {unknown.length > 0 ? (
                "가치를 모두 넣으면 보여 드려요."
              ) : (
                <>
                  가장 낮게 나와도 <span className="num font-bold">{bp(fl.min)}</span>이에요. 이게 나올 확률은{" "}
                  <span className="num font-bold">{pct(fl.p)}</span>예요.
                </>
              )}
            </p>
          </div>
          <div>
            <p className="font-semibold"><Term name="기댓값" /> 이상 나올 확률</p>
            <p className="text-[15px]">
              {unknown.length > 0 ? "가치를 모두 넣으면 보여 드려요." : <><span className="num font-bold">{pct(chanceAtLeast(o, ev))}</span>예요. 나머지는 평균보다 적게 받아요.</>}
            </p>
          </div>
          <div aria-live="polite">
            <p className="font-semibold">여러 번 열면</p>
            <div className="mt-1 grid grid-cols-[1fr_6rem] gap-2">
              <label className="block text-[15px]">
                얻고 싶은 것
                <select className={inputCls} value={t} onChange={(e) => setTarget((v) => ({ ...v, [sel]: +e.target.value }))}>
                  {product.rows.map((r, i) => <option key={i} value={i}>{r.item}</option>)}
                </select>
              </label>
              <label className="block text-[15px]">
                여는 횟수
                <input type="number" min={1} step={1} value={n} onChange={(e) => setN(Math.max(1, Math.floor(+e.target.value || 1)))} className={inputCls} />
              </label>
            </div>
            <p className="mt-2 text-[15px]">
              <span className="num font-bold">{num(n)}</span>번 열면 이걸 한 번 이상 얻을 확률은{" "}
              <span className="num font-bold text-lime-ink">{pct(atLeastOnce(o[t].p, n))}</span>예요.
            </p>
          </div>
        </section>
      </div>

      <section className="panel p-6" aria-labelledby="h-rank">
        <h2 id="h-rank" className="panel-head text-lg">4. 상품별 효율 순위</h2>
        <p className="mt-1 text-[15px] text-muted">효율은 기댓값(BP)을 가격(FC)으로 나눈 값이에요. 가격을 넣은 상품만 비교해요.</p>
        {ranked.length === 0 ? (
          <p className="mt-3 text-[15px]">아직 가격을 넣은 상품이 없어요. 1번에서 상품마다 가격을 넣어 보세요.</p>
        ) : (
          <ol className="mt-4 divide-y divide-line border-y border-line">
            {ranked.map((r, i) => (
              <li key={r.p.sn} className="py-3 grid grid-cols-[2rem_1fr] gap-x-3">
                <span className={`num text-xl font-extrabold ${i ? "text-muted" : "text-lime-ink"}`}>{i + 1}</span>
                <div className="min-w-0">
                  <p className="font-bold">{r.p.name}</p>
                  <p className="text-[15px]">
                    가격 <span className="num font-bold">{num(prices[r.p.sn])} FC</span>, 기댓값 <span className="num font-bold">{bp(r.ev)}</span>, FC 1개당{" "}
                    <span className="num font-bold text-lime-ink">{num(r.eff!)} BP</span>
                    {!r.known && <span className="text-warn"> (가치 미입력 포함)</span>}
                  </p>
                  <span className="bar block mt-1 max-w-xs"><i style={{ width: `${(r.eff! / ranked[0].eff!) * 100 || 0}%` }} /></span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
