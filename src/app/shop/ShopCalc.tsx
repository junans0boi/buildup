"use client";

import { useState } from "react";
import { Term } from "@/components/Term";
import { CHECKED, PRODUCTS, SOURCE, WEBSHOP, WEBSHOP_CHECKED, WEBSHOP_URL } from "@/lib/shop/data";
import { bp, josa } from "@/lib/format";
import { atLeastOnce, bestBasket, bySn, chanceAtLeast, expectedValue, floor, itemValue, outcomes, perFc, type Values } from "@/lib/shop/model";

const EOK = 100_000_000;
const inputCls = "mt-1 w-full h-11 px-3 border-2 border-line bg-white font-semibold num text-base";
const num = (n: number, d = 0) => n.toLocaleString("ko-KR", { maximumFractionDigits: d });
const pct = (p: number) => `${(p * 100).toLocaleString("ko-KR", { maximumSignificantDigits: 4 })}%`;

export function ShopCalc() {
  const [sel, setSel] = useState(PRODUCTS[0].sn);
  const [values, setValues] = useState<Values>({});
  const [own, setOwn] = useState<Record<number, number | undefined>>({});
  const [budget, setBudget] = useState(10_000);
  const [n, setN] = useState(10);
  const [target, setTarget] = useState<Record<number, number>>({});

  const product = bySn(sel)!;
  const o = outcomes(product, values);
  const ev = expectedValue(o);
  const unknown = o.filter((x) => !x.known);
  const fl = floor(o);
  // 기본 목표는 가장 드문 줄(대개 최고 등급)
  const t = target[sel] ?? o.reduce((best, x, i) => (x.p < o[best].p ? i : best), 0);

  const shop = WEBSHOP.map((it, i) => ({ it, ...itemValue(it, values, own[i]) }));
  // 가치를 모르는 상품은 추천에서 뺀다(0으로 넣지 않는다)
  const basket = bestBasket(shop.map((r) => ({ fc: r.it.fc, ev: r.known ? r.ev : 0, max: r.it.limit?.n })), budget);
  const left = shop.filter((r) => !r.known);

  const setValue = (key: string, raw: string) =>
    setValues((v) => ({ ...v, [key]: raw === "" ? undefined : Math.max(0, +raw || 0) * EOK }));

  return (
    <>
      <section className="panel p-6" aria-labelledby="h-buy" aria-live="polite">
        <h2 id="h-buy" className="panel-head text-lg">내 FC로 뭘 살까</h2>
        <label className="mt-4 block max-w-xs">
          <span className="font-semibold">가진 FC</span>
          <input
            type="number"
            min={0}
            max={300_000}
            step={100}
            value={budget}
            onChange={(e) => setBudget(Math.min(300_000, Math.max(0, Math.floor(+e.target.value || 0))))}
            className={inputCls}
          />
        </label>
        {basket.fc === 0 ? (
          <p className="mt-4 text-[15px]">이 FC로 살 수 있는, 가치를 아는 상품이 없어요.</p>
        ) : (
          <>
            <p className="mt-4 text-xl sm:text-2xl font-extrabold leading-snug">
              평균 <span className="num text-lime-ink">{bp(basket.ev)}</span>어치가 나오는 조합이에요.
            </p>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {basket.counts.map((n, i) =>
                n ? (
                  <li key={i} className="py-2 grid grid-cols-[1fr_auto] gap-x-3">
                    <span className="min-w-0 font-semibold break-keep">{WEBSHOP[i].name}</span>
                    <span className="num font-bold">{n}개</span>
                    <span className="col-span-2 text-[15px] text-muted num">
                      {num(n * WEBSHOP[i].fc)} FC · 기댓값 {bp(n * shop[i].ev)}
                    </span>
                  </li>
                ) : null,
              )}
            </ul>
            <p className="mt-2 text-[15px]">
              쓰는 FC <span className="num font-bold">{num(basket.fc)}</span>, 남는 FC <span className="num font-bold">{num(budget - basket.fc)}</span>. FC 1개당 평균{" "}
              <span className="num font-bold">{bp(perFc(basket.ev, basket.fc)!)}</span>.
            </p>
          </>
        )}
        <p className="mt-3 text-[15px] text-muted">
          구매 제한(계정 N회, 월 50회) 안에서 <Term name="기댓값" /> 합이 가장 큰 조합을 골랐어요. 평균일 뿐 실제로 나오는 값은 운에 따라 크게 달라요. 이미 산 횟수는 빼지 않았어요.
          {left.length > 0 && ` 가치를 모르는 상품 ${left.length}개는 추천에서 뺐어요. 아래 목록에서 1개 가치를 넣으면 함께 계산해요.`}
        </p>
      </section>

      <section className="panel p-6" aria-labelledby="h-shop">
        <h2 id="h-shop" className="panel-head text-lg">웹 상점 FC 상품</h2>
        <p className="mt-1 text-[15px] text-muted">
          <a href={WEBSHOP_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">넥슨 웹 상점</a>을 {WEBSHOP_CHECKED}에 보고 옮긴 목록이에요(자동으로 갱신되지 않아요). 이벤트 코인(쓸돌 코인)은 0으로 계산해요.
        </p>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {shop.map(({ it, ev, known, missing }, i) => (
            <li key={it.name} className="py-3">
              <p className="font-bold break-keep">{it.name}</p>
              <p className="text-[15px]">
                <span className="num font-bold">{num(it.fc)} FC</span>
                {it.limit && <> · {it.limit.per} {it.limit.n}회</>}
                {it.until && <span className="text-muted"> · {it.until}까지</span>}
              </p>
              {known ? (
                <p className="text-[15px]">
                  기댓값 <span className="num font-bold">{bp(ev)}</span>, FC 1개당 <span className="num font-bold text-lime-ink">{bp(perFc(ev, it.fc)!)}</span>
                  {own[i] !== undefined && " (직접 넣은 값)"}
                </p>
              ) : (
                <p className="text-[15px] text-warn">
                  가치를 몰라요: 선수팩 결과가 &quot;기준가 TOP N위&quot;로만 공개돼 선수별 시세로 값을 매길 수 없어요.
                </p>
              )}
              {(!known || own[i] !== undefined) && (
                <label className="mt-1 flex flex-wrap items-center gap-2 text-[15px]">
                  1개 가치
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={own[i] === undefined ? "" : own[i]! / EOK}
                    onChange={(e) => setOwn((v) => ({ ...v, [i]: e.target.value === "" ? undefined : Math.max(0, +e.target.value || 0) * EOK }))}
                    placeholder="직접 입력"
                    aria-label={`${it.name} 1개 가치 (억 BP)`}
                    className="w-32 h-11 px-3 border-2 border-line bg-white font-semibold num text-base"
                  />
                  억 BP
                </label>
              )}
              <details className="mt-1 text-[15px]">
                <summary className="cursor-pointer min-h-11 flex items-center text-muted">구성품{missing.length > 0 && ` (값 모름 ${missing.length})`}</summary>
                <ul className="pl-4 list-disc">
                  {it.parts.map((p) => (
                    <li key={p.name}>
                      {p.sn !== undefined ? (
                        <a href={SOURCE(p.sn)} target="_blank" rel="noreferrer" className="underline underline-offset-4 break-keep">{p.name}</a>
                      ) : (
                        p.name
                      )}{" "}
                      × <span className="num">{p.qty}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel p-6" aria-label="확률표 결론" aria-live="polite">
        <p className="text-xl sm:text-2xl font-extrabold leading-snug">
          {product.name} 1개를 열면 평균 <span className="num text-lime-ink">{bp(ev)}</span>어치가 나와요.
        </p>
        {unknown.length > 0 && (
          <p className="mt-2 text-[15px] text-muted">
            가치를 모르는 결과 {unknown.length}줄(확률 합 {pct(unknown.reduce((s, x) => s + x.p, 0))})은 0으로 계산해서 실제보다 낮게 나와요. 아래에 넣으면 반영돼요.
          </p>
        )}
      </section>

      <section className="panel p-6" aria-labelledby="h-pick">
        <h2 id="h-pick" className="panel-head text-lg">확률표 자세히 보기</h2>
        <p className="mt-1 text-[15px] text-muted">넥슨 확률 공개 페이지(확인 {CHECKED})를 옮긴 상품이에요. 스페셜 상점(코인) 상품도 있어요.</p>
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
      </section>

      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-8 items-start">
        <section className="panel p-6" aria-labelledby="h-table">
          <h2 id="h-table" className="panel-head text-lg">확률표와 가치</h2>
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
          <h2 id="h-odds" className="panel-head text-lg">운이 나쁘면, 좋으면</h2>
          <div>
            <p className="font-semibold">최소 보장</p>
            <p className="text-[15px]">
              {unknown.length > 0 ? (
                "가치를 모두 넣으면 보여 드려요."
              ) : (
                <>
                  가장 낮게 나와도 <span className="num font-bold">{josa(bp(fl.min), "이에요/예요")}</span>. 이게 나올 확률은{" "}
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

    </>
  );
}
