"use client";

import { useMemo, useState } from "react";
import { Term } from "@/components/Term";
import { SUCCESS } from "@/lib/enhance/data";
import { attemptQuantiles, costPerAttempt, cumOvr, expectedAttempts, step, type EnhanceConfig } from "@/lib/enhance/model";

const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
const gradeCls = (l: number) => (l >= 11 ? "plat" : l >= 8 ? "gold" : l >= 5 ? "silver" : l >= 2 ? "bronze" : "");
const inputCls = "mt-1 w-full h-11 px-3 border-2 border-line bg-white font-semibold num text-base";
const lv = (n: number) => `${n}강`;

export function Enhancer() {
  const [start, setStart] = useState(5);
  const [goal, setGoal] = useState(8);
  const [material, setMaterial] = useState(0);
  const [gauge, setGauge] = useState(100);
  const [protect, setProtect] = useState(false);
  const [price, setPrice] = useState(1000);
  const [protectPrice, setProtectPrice] = useState(0);

  const cfg: EnhanceConfig = useMemo(() => ({ material, gauge, protect }), [material, gauge, protect]);
  const perTry = costPerAttempt(price, protectPrice, cfg);
  const goals = Array.from({ length: 13 - start }, (_, i) => start + i + 1);
  const exp = expectedAttempts(start, goal, cfg);
  const [q50, q90] = useMemo(() => attemptQuantiles(start, goal, cfg, [0.5, 0.9]), [start, goal, cfg]);
  const rows = useMemo(
    () => goals.map((k) => ({ k, p: +((SUCCESS[k - 1] * gauge) / 100).toFixed(2), e: expectedAttempts(start, k, cfg) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [start, cfg, gauge],
  );

  // 직접 강화해 보기
  const [cur, setCur] = useState(start);
  const [att, setAtt] = useState(0);
  const [msg, setMsg] = useState("시작 강화에서 출발해요.");
  const reset = () => {
    setCur(start);
    setAtt(0);
    setMsg("시작 강화에서 출발해요.");
  };
  const tryN = (n: number) => {
    let c = cur;
    let a = att;
    let m = "";
    for (let i = 0; i < n && c < goal; i++) {
      const to = step(c, cfg, Math.random);
      a++;
      m = to > c ? `${a}번째 성공, ${to}강이 됐어요${to - c === 2 ? " (크리티컬)" : ""}.` : to < c ? `${a}번째 실패, ${to}강으로 내려갔어요.` : `${a}번째 실패, ${to}강에 머물러요.`;
      c = to;
    }
    setCur(c);
    setAtt(a);
    setMsg(c >= goal ? `${goal}강 도착. ${fmt(a)}번 만에 성공했어요.` : m);
  };
  const onStart = (v: number) => {
    setStart(v);
    setCur(v);
    setAtt(0);
    setMsg("시작 강화에서 출발해요.");
    if (goal <= v) setGoal(v + 1);
  };

  return (
    <>
      <section className="panel p-6" aria-label="결론" aria-live="polite">
        <p className="text-xl sm:text-2xl font-extrabold leading-snug">
          {lv(start)}에서 {lv(goal)}까지 평균 <span className="num text-lime-ink">{fmt(exp)}번</span> 시도하고, 약{" "}
          <span className="num text-lime-ink">{fmt(exp * perTry)} BP</span>가 들어요.
        </p>
        <p className="mt-2 text-[15px] text-muted">
          운이 보통이면(중앙값) {q50 === null ? "수십만" : fmt(q50)}번, 운이 나쁘면(10번 중 9번은 끝나는 횟수) {q90 === null ? "수십만" : fmt(q90)}번 안에 끝나요. 이때 돈은 각각 약{" "}
          {q50 === null ? "-" : fmt(q50 * perTry)} BP, {q90 === null ? "-" : fmt(q90 * perTry)} BP예요.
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
              <select className={inputCls} value={goal} onChange={(e) => { setGoal(+e.target.value); reset(); }}>
                {goals.map((k) => <option key={k} value={k}>{k}강</option>)}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="font-semibold"><Term name="재료" /> 종류</span>
              <select className={inputCls} value={material} onChange={(e) => setMaterial(+e.target.value)}>
                <option value={0}>다른 선수 (일반 복구표)</option>
                {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>같은 선수 {i + 1}강 카드</option>)}
              </select>
            </label>
            <label className="block">
              <span className="font-semibold">재료 1장 값 (BP)</span>
              <input type="number" min={0} step={100} value={price} onChange={(e) => setPrice(Math.max(0, +e.target.value || 0))} className={inputCls} />
            </label>
            <div>
              <label className="flex items-center gap-3 min-h-[44px] font-semibold">
                <input type="checkbox" className="w-5 h-5" checked={protect} onChange={(e) => setProtect(e.target.checked)} />
                <Term name="보호권" /> 사용 <span className="text-sm text-warn">비공식</span>
              </label>
              <label className="block">
                <span className="text-[15px]">보호권 1장 값 (BP)</span>
                <input type="number" min={0} step={100} value={protectPrice} disabled={!protect} onChange={(e) => setProtectPrice(Math.max(0, +e.target.value || 0))} className={inputCls + " disabled:opacity-40"} />
              </label>
            </div>
          </div>
          {protect && <p className="mt-3 text-[15px] text-muted">보호권 효과는 공식 확인 전이라, 실패해도 강화가 그대로라고 가정했어요(비공식).</p>}
          <p className="mt-3 text-[15px] text-muted">BP는 게임 안 돈이에요. 재료 값을 내가 사는 값으로 바꿔 보세요.</p>

          <h3 className="mt-7 font-bold text-lg"><Term name="강화부스트">강화 부스트 게이지</Term></h3>
          <div className="mt-2 flex items-center gap-4">
            <input type="range" min={1} max={100} value={gauge} onChange={(e) => setGauge(+e.target.value)} className="flex-1 h-11" aria-label="강화 부스트 게이지 퍼센트" />
            <p className="num text-2xl font-extrabold w-20 text-right">{gauge}%</p>
          </div>
          <span className="bar block mt-1"><i style={{ width: `${gauge}%` }} /></span>
          <p className="mt-2 text-[15px]">
            {start}강→{start + 1}강 성공 확률은 표 <span className="num font-bold">{SUCCESS[start]}%</span> × 게이지 <span className="num font-bold">{gauge}%</span> ={" "}
            <span className="num font-bold text-lime-ink">{+((SUCCESS[start] * gauge) / 100).toFixed(2)}%</span>예요.
          </p>
          <p className="mt-1 text-[15px] text-muted">게이지가 차는 계산식은 공식 확인 전(비공식)이라, 공식 강화 부스트 도우미에서 본 값을 직접 넣어 주세요.</p>
        </section>

        <section className="panel p-6" aria-labelledby="h-sim">
          <h2 id="h-sim" className="panel-head text-lg">2. 직접 강화해 보기</h2>
          <p className="mt-1 text-[15px] text-muted">버튼을 누를 때마다 위 조건대로 한 번씩 강화해요. 실패해도 카드는 사라지지 않고, 낮은 강화로 내려가요.</p>
          <div className="mt-5 flex items-center gap-4">
            <span className={`grade text-lg h-9 min-w-[56px] ${gradeCls(cur)}`}>{cur}강</span>
            <p className="text-[15px]">시도 <span className="num font-bold text-lg">{fmt(att)}</span>번, 쓴 돈 <span className="num font-bold text-lg">{fmt(att * perTry)}</span> BP</p>
          </div>
          <span className="bar block mt-3"><i style={{ width: `${Math.min(100, Math.max(0, ((cur - 1) / (goal - 1)) * 100))}%` }} /></span>
          <p className="mt-2 font-semibold" aria-live="polite">{msg}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button className="btn-go disabled:opacity-40" disabled={cur >= goal} onClick={() => tryN(1)}>강화 시도</button>
            <button className="btn-ghost text-navy disabled:opacity-40" disabled={cur >= goal} onClick={() => tryN(1_000_000)}>목표까지 자동</button>
            <button className="h-11 px-3 text-muted font-semibold underline underline-offset-4" onClick={reset}>처음으로</button>
          </div>
        </section>
      </div>

      <section className="panel p-6" aria-labelledby="h-tab">
        <h2 id="h-tab" className="panel-head text-lg">3. 단계별 성공 확률과 기대 비용</h2>
        <p className="mt-1 text-[15px] text-muted">{lv(start)}에서 각 목표까지 갈 때 평균 시도와 비용이에요. 실패해서 내려가는 것까지 계산했어요.</p>
        <ol className="mt-4 divide-y divide-line border-y border-line">
          {rows.map(({ k, p, e }) => (
            <li key={k} className="py-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 items-center">
              <span className={`grade ${gradeCls(k)} text-[15px] h-8 min-w-[52px]`}>{k}강</span>
              <div className="min-w-0">
                <p className="font-semibold">
                  <span className="num">{k - 1}→{k}</span> 성공 확률 <span className="num text-lime-ink">{p}%</span>{" "}
                  <span className="text-muted font-normal">누적 OVR +{cumOvr(k) - cumOvr(start)}</span>
                </p>
                <span className="bar block mt-1 max-w-xs"><i style={{ width: `${p}%` }} /></span>
              </div>
              <p className="col-span-2 text-[15px] text-muted">
                {start}강에서 여기까지 평균 <span className="num font-bold text-ink">{fmt(e)}번</span>, <span className="num font-bold text-ink">{fmt(e * perTry)} BP</span>.{" "}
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
