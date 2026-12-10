"use client";

import { useMemo, useState } from "react";
import { LOADING, priceKey, PriceSource, usePrices } from "@/components/Price";
import { Term } from "@/components/Term";
import { SUCCESS } from "@/lib/enhance/data";
import { bp, josa } from "@/lib/format";
import { attemptQuantiles, costPerAttempt, cumOvr, effectiveGauge, expectedAttempts, expectedCost, gradeTone, PROTECT_FROM, type EnhanceConfig } from "@/lib/enhance/model";
import type { PriceView } from "@/lib/price/actions";
import type { CardHit } from "./actions";
import { BpInput } from "./BpInput";
import { CardSearch } from "./CardSearch";
import { EnhanceStage } from "./EnhanceStage";
import { EnhanceHelp } from "./Help";

const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
const inputCls = "mt-1 w-full h-11 px-3 border-2 border-line bg-white font-semibold num text-base";
const lv = (n: number) => `${n}강`;

export function Enhancer() {
  const [start, setStart] = useState(5);
  const [goal, setGoal] = useState(8);
  const [material, setMaterial] = useState(0);
  const [gauge, setGauge] = useState(100);
  const [protect, setProtect] = useState(0);
  const [event, setEvent] = useState(0);
  // 재료값은 사람마다 크게 달라 기본값을 두지 않는다(예전 기본 1,000 BP는 첫 결론을 오해하게 했다)
  const [typed, setTyped] = useState<{ v: number | null; for: string }>({ v: null, for: "" });
  const [target, setTarget] = useState<CardHit | null>(null);
  const [matCard, setMatCard] = useState<CardHit | null>(null);
  const [matLv, setMatLv] = useState(1);
  // 고른 카드의 시세. 재료가 같은 선수면 그 강화의 강화 대상 시세, 다른 선수면 고른 재료 카드 시세
  const matPair: [number, number] | null = protect === 0 && material > 0 ? (target ? [target.spid, material] : null) : matCard ? [matCard.spid, matLv] : null;
  const prices = usePrices([...(target ? [[target.spid, start], [target.spid, goal]] as [number, number][] : []), ...(matPair ? [matPair] : [])]);
  const view = (pair: [number, number] | null) => (pair ? prices[priceKey(...pair)] ?? LOADING : null);
  const matView = view(matPair), startView = view(target && [target.spid, start]), goalView = view(target && [target.spid, goal]);
  const autoKey = matPair ? priceKey(...matPair) : "";
  const autoPrice = matView?.price ?? null;
  // 직접 넣은 값이 시세보다 앞선다. 재료를 바꾸면 다시 시세로 채운다
  const price = !autoKey || typed.for === autoKey ? typed.v : autoPrice;
  const [protectPrice, setProtectPrice] = useState<number | null>(null);
  const hasPrice = price !== null;

  const cfg: EnhanceConfig = useMemo(() => ({ material, gauge, protect, event }), [material, gauge, protect, event]);
  const g = effectiveGauge(cfg);
  const costAt = (i: number) => costPerAttempt(i, price ?? 0, protectPrice ?? 0, cfg);
  const goals = Array.from({ length: 13 - start }, (_, i) => start + i + 1);
  const exp = expectedAttempts(start, goal, cfg);
  const expCost = expectedCost(start, goal, cfg, costAt);
  // 보호가 5강 미만에 안 걸리면 1회 비용이 단계마다 달라져, 분위수 x 1회 비용이 맞지 않는다
  const flatCost = protect === 0 || !protectPrice || (protect === 1 && start >= PROTECT_FROM);
  const [q50, q90] = useMemo(() => attemptQuantiles(start, goal, cfg, [0.5, 0.9]), [start, goal, cfg]);
  const rows = useMemo(
    () => goals.map((k) => ({ k, p: +((SUCCESS[k - 1] * g) / 100).toFixed(2), e: expectedAttempts(start, k, cfg), c: expectedCost(start, k, cfg, costAt) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [start, cfg, price, protectPrice],
  );

  const onStart = (v: number) => {
    setStart(v);
    if (goal <= v) setGoal(v + 1);
  };

  return (
    <>
      <EnhanceHelp />
      <section className="panel p-6" aria-label="결론" aria-live="polite">
        <p className="text-xl sm:text-2xl font-extrabold leading-snug">
          {lv(start)}에서 {lv(goal)}까지 평균 <span className="num text-lime-ink">{fmt(exp)}번</span>{" "}
          {hasPrice ? <>시도하고, 약 <span className="num text-lime-ink">{bp(expCost)}</span>가 들어요.</> : "시도해요."}
        </p>
        {goalView?.price != null && <p className="mt-1 font-bold">성공하면 {target?.name} {lv(goal)} 시세는 <span className="num">{bp(goalView.price)}</span>{startView?.price != null && <> (지금 {lv(start)} {bp(startView.price)})</>}예요.</p>}
        <p className="mt-2 text-[15px] text-muted">
          운이 보통이면(중앙값) {q50 === null ? "수십만" : fmt(q50)}번, 운이 나쁘면(10번 중 9번은 끝나는 횟수) {q90 === null ? "수십만" : fmt(q90)}번 안에 끝나요.
          {!hasPrice
            ? " 아래에 재료 1장 값을 넣으면 드는 BP도 계산해 드려요."
            : flatCost
              ? q90 !== null && q50 !== null
                ? ` 이때 돈은 각각 약 ${bp(q50 * costAt(start))}, ${josa(bp(q90 * costAt(start)), "이에요/예요")}.`
                : q50 !== null ? ` 운이 보통일 때 돈은 약 ${josa(bp(q50 * costAt(start)), "이에요/예요")}.` : ""
              : ` ${PROTECT_FROM}강 아래로 떨어지면 보호 비용이 빠져서, 횟수별 돈은 따로 계산하지 않았어요.`}
        </p>
      </section>

      <div className="grid lg:grid-cols-2 gap-8 items-start">
        <section className="panel p-6" aria-labelledby="h-set">
          <h2 id="h-set" className="panel-head text-lg">1. 조건 고르기</h2>
          <div className="mt-5 grid sm:grid-cols-2 gap-x-5 gap-y-4">
            <label className="block">
              <span className="font-semibold">현재 <Term name="강화" /></span>
              <select className={inputCls} value={start} onChange={(e) => onStart(+e.target.value)}>
                {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}강</option>)}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold">목표 강화</span>
              <select className={inputCls} value={goal} onChange={(e) => setGoal(+e.target.value)}>
                {goals.map((k) => <option key={k} value={k}>{k}강</option>)}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="font-semibold"><Term name="재료" /> 종류</span>
              <select className={inputCls + " disabled:opacity-40"} value={protect > 0 ? 0 : material} disabled={protect > 0} onChange={(e) => setMaterial(+e.target.value)}>
                <option value={0}>다른 선수 (일반 복구표)</option>
                {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>같은 선수 {i + 1}강 카드</option>)}
              </select>
            </label>
            <div className="sm:col-span-2 p-4 bg-[#F2F5F8] space-y-3">
              <p className="font-bold">시세로 채우기 <span className="font-normal text-muted text-[15px]">선택. 카드를 고르면 재료 값에 시세를 넣어 드려요.</span></p>
              <CardSearch label="강화할 선수" card={target} onPick={(c) => { setTarget(c); setTyped({ v: null, for: "" }); }} />
              {target && startView && goalView && (
                <p className="text-[15px]">{lv(start)} 시세 <PriceText v={startView} />, 성공하면 {lv(goal)} 시세 <PriceText v={goalView} /></p>
              )}
              {protect === 0 && material > 0 ? (
                !target && <p className="text-[15px] text-muted">재료가 같은 선수 {material}강이라, 강화할 선수를 고르면 그 {material}강 시세로 채워요.</p>
              ) : (
                <div className="grid sm:grid-cols-[1fr_120px] gap-3 items-end">
                  <CardSearch label="재료 선수" card={matCard} onPick={(c) => { setMatCard(c); setTyped({ v: null, for: "" }); }} />
                  <label className="block">
                    <span className="font-semibold">재료 강화</span>
                    <select className={inputCls} value={matLv} onChange={(e) => { setMatLv(+e.target.value); setTyped({ v: null, for: "" }); }}>
                      {Array.from({ length: 13 }, (_, i) => <option key={i} value={i + 1}>{i + 1}강</option>)}
                    </select>
                  </label>
                </div>
              )}
              {matView && <p className="text-[15px]">재료 1장 시세 <PriceText v={matView} />{typed.for === autoKey && autoKey ? " (직접 넣은 값으로 계산 중)" : ""}</p>}
              {(target || matView) && <PriceSource views={[startView, goalView, matView].filter((v) => v !== null)} className="text-[13px] text-muted" />}
            </div>
            <div className="sm:col-span-2">
              <BpInput key={`${autoKey}-${autoPrice ?? ""}`} label="재료 1장 값 (BP)" placeholder="값을 넣으면 계산해요. 예: 3,000만"
                initial={autoKey && autoPrice !== null ? autoPrice.toLocaleString("ko-KR") : ""} onChange={(v) => setTyped({ v, for: autoKey })} />
            </div>
            <fieldset className="sm:col-span-2">
              <legend className="font-semibold"><Term name="등급 보호" /> 확률</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {[0, 0.5, 1].map((v) => (
                  <button key={v} type="button" aria-pressed={protect === v} onClick={() => setProtect(v)}
                    className={`h-11 px-4 border-2 font-semibold ${protect === v ? "border-navy bg-navy text-white" : "border-line bg-white"}`}>
                    {v === 0 ? "없음" : `${v * 100}%`}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="sm:col-span-2">
              <BpInput label="100% 보호 1회 비용 (BP)" placeholder="예: 2억 8,480만" disabled={protect === 0} onChange={setProtectPrice} />
            </div>
          </div>
          {protect > 0 && (
            <p className="mt-3 text-[15px] text-muted">
              실패하면 {protect * 100}% 확률로 강화가 그대로 남고, 나머지는 원래대로 떨어져요. 보호 비용은 확률에 비례해서 1회{" "}
              {josa(bp((protectPrice ?? 0) * protect), "이에요/예요")}. 보호는 {PROTECT_FROM}강→{PROTECT_FROM + 1}강 시도부터 걸리고(그 아래는 보호 없이 계산),
              {" "}5→6~7→8강은 공지의 대상 클래스만, 8→9강부터는 모든 선수가 쓸 수 있어요. 보호를 쓰면 같은 선수를 재료로 넣을 수 없어요.
            </p>
          )}
          <p className="mt-3 text-[15px] text-muted">BP는 게임 안 돈이에요. 재료 값은 이적시장에서 내가 사는 값을 넣어 주세요. 비워 두면 시도 횟수만 계산해요.</p>

          <h3 className="mt-7 font-bold text-lg"><Term name="강화부스트">강화 부스트 게이지</Term></h3>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="게이지 칸 수">
            {[1, 2, 3, 4, 5].map((k) => (
              <button key={k} type="button" aria-pressed={gauge === k * 20} onClick={() => setGauge(k * 20)}
                className={`h-11 px-4 border-2 font-semibold ${gauge === k * 20 ? "border-navy bg-navy text-white" : "border-line bg-white"}`}>
                {k}칸
              </button>
            ))}
          </div>
          <p className="mt-1 text-[15px] text-muted">게임처럼 칸으로 고르거나(1칸 = 20%, 5칸 = 100%), 아래 막대로 % 단위로 맞춰요.</p>
          <div className="mt-2 flex items-center gap-4">
            <input type="range" min={1} max={100} value={gauge} onChange={(e) => setGauge(+e.target.value)} className="flex-1 h-11" aria-label="강화 부스트 게이지 퍼센트" />
            <p className="num text-2xl font-extrabold w-24 text-right">{gauge}%<span className="block text-[15px] font-semibold text-muted">{+(gauge / 20).toFixed(1)}칸</span></p>
          </div>
          <span className="bar block mt-1"><i style={{ width: `${gauge}%` }} /></span>
          <p className="mt-2 text-[15px]">
            {start}강→{start + 1}강 성공 확률은 표 <span className="num font-bold">{SUCCESS[start]}%</span> × 게이지 <span className="num font-bold">{+g.toFixed(1)}%</span> ={" "}
            <span className="num font-bold text-lime-ink">{+((SUCCESS[start] * g) / 100).toFixed(2)}%</span>예요.
          </p>
          <p className="mt-1 text-[15px] text-muted">재료로 게이지가 차는 계산식은 공개되지 않아서, 공식 강화 부스트 도우미에서 본 재료 게이지를 직접 넣어 주세요.</p>

          <fieldset className="mt-5">
            <legend className="font-semibold"><Term name="이벤트 부스트" /> <span className="text-sm text-warn">비공식</span></legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {[0, 25, 35].map((v) => (
                <button key={v} type="button" aria-pressed={event === v} onClick={() => setEvent(v)}
                  className={`h-11 px-4 border-2 font-semibold ${event === v ? "border-navy bg-navy text-white" : "border-line bg-white"}`}>
                  {v === 0 ? "없음" : `${v}%`}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[15px] text-muted">
              일반 이벤트는 보통 25%, PC방 이벤트는 25% 또는 35%였어요. PC방에서 강화하면 PC방 부스트 하나만 적용돼요. 재료 게이지에 곱해서 계산했어요
              (예: 재료 48% × 1.25 = 60%). 공지가 곱인지 합인지 밝히지 않아 비공식이고, 이벤트마다 적용 단계가 달라 모든 단계에 적용했어요.
            </p>
          </fieldset>
        </section>

        <div className="lg:sticky lg:top-20">
          <EnhanceStage key={`${start}-${goal}`} start={start} goal={goal} cfg={cfg} costAt={costAt} hasPrice={hasPrice} expected={exp} />
        </div>
      </div>

      <section className="panel p-6" aria-labelledby="h-tab">
        <h2 id="h-tab" className="panel-head text-lg">3. 단계별 성공 확률과 기대 비용</h2>
        <p className="mt-1 text-[15px] text-muted">{lv(start)}에서 각 목표까지 갈 때 평균 시도와 비용이에요. 실패해서 내려가는 것까지 계산했어요.</p>
        <ol className="mt-4 divide-y divide-line border-y border-line">
          {rows.map(({ k, p, e, c }) => (
            <li key={k} className="py-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 items-center">
              <span className={`grade ${gradeTone(k)} text-[15px] h-8 min-w-[52px]`}>{k}강</span>
              <div className="min-w-0">
                <p className="font-semibold">
                  <span className="num">{k - 1}→{k}</span> 성공 확률 <span className="num text-lime-ink">{p}%</span>{" "}
                  <span className="text-muted font-normal">누적 OVR +{cumOvr(k) - cumOvr(start)}</span>
                </p>
                <span className="bar block mt-1 max-w-xs"><i style={{ width: `${p}%` }} /></span>
              </div>
              <p className="col-span-2 text-[15px] text-muted">
                {start}강에서 여기까지 평균 <span className="num font-bold text-ink">{fmt(e)}번</span>{hasPrice && <>, <span className="num font-bold text-ink">{bp(c)}</span></>}.{" "}
                {p < 10 ? "한 번에 오를 확률이 낮아 크게 쌓이는 구간이에요." : "비교적 잘 오르는 구간이에요."}
              </p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[15px] text-muted">
          성공 확률·복구 확률·<Term name="크리티컬" />은 공식 공지(26.4 기준) 표 값이에요. 크리티컬은 같은 선수를 재료로 쓸 때만 계산에 넣었어요.
        </p>
      </section>
    </>
  );
}

/** 시세 하나. 없으면 "없음(이유)": 앞에 "… 시세"가 붙는다. */
function PriceText({ v }: { v: PriceView }) {
  return v.price === null ? <span className="text-muted">없음({v.reason})</span> : <b className="num">{bp(v.price)}</b>;
}
