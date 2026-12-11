"use client";

import { useState } from "react";
import { Term } from "@/components/Term";
import { bigNum, bp, josa } from "@/lib/format";
import { PRACTICE_COST, PRACTICE_PRODUCT, PRACTICE_SN, PRACTICE_START_FC, drawRow } from "@/lib/fun/model";
import { CHECKED, SOURCE } from "@/lib/shop/data";

const ROWS = PRACTICE_PRODUCT.rows;
const BEST = ROWS.reduce((b, r, i) => (r.bp! > ROWS[b].bp! ? i : b), 0);
const EMPTY: (number | null)[] = Array(9).fill(null);

export function Practice() {
  const [cells, setCells] = useState(EMPTY);
  const [last, setLast] = useState<number | null>(null);

  const got = cells.filter((c): c is number => c !== null);
  const fc = PRACTICE_START_FC - got.length * PRACTICE_COST;
  const done = fc < PRACTICE_COST || got.length === cells.length;

  function pick(i: number) {
    if (cells[i] !== null || fc < PRACTICE_COST) return;
    const r = drawRow(ROWS, Math.random);
    setCells(cells.map((c, j) => (j === i ? r : c)));
    setLast(r);
  }
  function reset() {
    setCells(EMPTY);
    setLast(null);
  }

  return (
    <section id="practice" className="box scroll-mt-20" aria-labelledby="h-practice">
      <h2 id="h-practice" className="text-[19px] font-bold mx-5 sm:mx-6 mt-5">상점 연습실 <span className="text-[15px] text-warn">연습용</span></h2>
      <div className="p-5 sm:p-6">
        <p className="text-lg font-bold">가짜 <Term name="가짜 FC">FC</Term>로 넥슨 상품 하나를 미리 열어 봐요.</p>
        <p className="mt-1 font-semibold">{PRACTICE_PRODUCT.name}</p>
        <p className="mt-1 text-[15px] text-mute">
          확률은 넥슨이 공개한 실제 확률이에요({ROWS.map((r) => `${bigNum(r.bp!)} ${r.percent}%`).join(", ")}).{" "}
          <a href={SOURCE(PRACTICE_SN)} target="_blank" rel="noreferrer" className="text-amber underline underline-offset-4">넥슨 확률 공개 페이지</a>, 확인 {CHECKED}.
          칸을 누르면 한 번에 가짜 FC {PRACTICE_COST}개가 줄어요. 가격은 실제 가격이 아니에요.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <p>남은 가짜 FC <span className="num text-[26px] text-amber">{fc.toLocaleString("ko-KR")}</span></p>
          <button type="button" onClick={reset} className="btn ghost">다시 시작</button>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 max-w-sm">
          {cells.map((c, i) => (
            // disabled 대신 aria-disabled: 연 칸에서도 키보드 포커스가 사라지지 않게 한다.
            <button
              key={i}
              type="button"
              onClick={() => pick(i)}
              aria-disabled={c !== null || fc < PRACTICE_COST}
              aria-label={c !== null ? `${i + 1}번 칸, ${ROWS[c].item}` : `${i + 1}번 칸`}
              className={`h-16 rounded-lg border font-bold num text-[19px] ${c === BEST ? "bg-amber border-amber text-[#1A1204]" : c !== null ? "bg-night border-rule text-mute" : "bg-stand2 border-[#33445C] hover:border-amber"}`}
            >
              {c !== null ? bigNum(ROWS[c].bp!) : i + 1}
            </button>
          ))}
        </div>
        <p className="mt-4 text-lg font-bold" aria-live="polite">{last !== null ? `${josa(ROWS[last].item, "이/가")} 나왔어요.` : "칸을 골라 보세요."}</p>
        {got.length > 0 && (
          <p className="text-[15px] text-mute">
            지금까지 {ROWS.map((r, i) => `${bigNum(r.bp!)} ${got.filter((x) => x === i).length}번`).join(", ")}, 합{" "}
            {bp(got.reduce((s, x) => s + ROWS[x].bp!, 0))}
            {done && ". 더 뽑을 수 없어요. 다시 시작할 수 있어요."}
          </p>
        )}
      </div>
    </section>
  );
}
