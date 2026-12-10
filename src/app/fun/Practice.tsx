"use client";

import { useState } from "react";
import { Term } from "@/components/Term";
import { PRACTICE_COST, PRACTICE_GRADES, PRACTICE_START_FC, drawGrade, type PracticeGrade } from "@/lib/fun/model";

const EMPTY: (PracticeGrade | null)[] = Array(9).fill(null);
const pct = (name: PracticeGrade) => Math.round(PRACTICE_GRADES.find((g) => g.name === name)!.p * 100);

export function Practice() {
  const [cells, setCells] = useState(EMPTY);
  const [last, setLast] = useState<PracticeGrade | null>(null);

  const opened = cells.filter(Boolean).length;
  const fc = PRACTICE_START_FC - opened * PRACTICE_COST;
  const count = (name: PracticeGrade) => cells.filter((c) => c === name).length;
  const done = fc < PRACTICE_COST || opened === cells.length;

  function pick(i: number) {
    if (cells[i] || fc < PRACTICE_COST) return;
    const g = drawGrade(Math.random);
    setCells(cells.map((c, j) => (j === i ? g : c)));
    setLast(g);
  }
  function reset() {
    setCells(EMPTY);
    setLast(null);
  }

  return (
    <section id="practice" className="panel scroll-mt-20" aria-labelledby="h-practice">
      <h2 id="h-practice" className="panel-head text-xl mx-6 mt-5">상점 연습실 <span className="text-[15px] text-warn">연습용</span></h2>
      <div className="p-6">
        <p className="text-lg font-bold">가짜 <Term name="가짜 FC">FC</Term>로 뽑기를 미리 해 봐요.</p>
        <p className="mt-1 text-[15px] text-muted">
          칸을 누르면 한 번에 {PRACTICE_COST} FC가 줄어요. 확률은 실제 확률이 아니라 이 연습용으로 정한 예시(일반 {pct("일반")}%, 희귀 {pct("희귀")}%, 최고 {pct("최고")}%)예요.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <p>남은 가짜 FC <span className="num text-2xl font-bold">{fc.toLocaleString("ko-KR")}</span></p>
          <button type="button" onClick={reset} className="h-11 px-4 border-2 border-line font-semibold">다시 시작</button>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 max-w-sm">
          {cells.map((c, i) => (
            // disabled 대신 aria-disabled: 연 칸에서도 키보드 포커스가 사라지지 않게 한다.
            <button
              key={i}
              type="button"
              onClick={() => pick(i)}
              aria-disabled={!!c || fc < PRACTICE_COST}
              aria-label={c ? `${i + 1}번 칸, ${c} 등급` : `${i + 1}번 칸`}
              className={`h-16 border-2 border-line font-bold num ${c === "최고" ? "bg-lime" : c ? "bg-bg" : "bg-white"}`}
            >
              {c ?? i + 1}
            </button>
          ))}
        </div>
        <p className="mt-4 text-lg font-bold" aria-live="polite">{last ? `${last} 등급이 나왔어요.` : "칸을 골라 보세요."}</p>
        {opened > 0 && (
          <p className="text-[15px] text-muted">
            지금까지 일반 {count("일반")}, 희귀 {count("희귀")}, 최고 {count("최고")}
            {done && ". 더 뽑을 수 없어요. 다시 시작할 수 있어요."}
          </p>
        )}
      </div>
    </section>
  );
}
