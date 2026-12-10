"use client";

import { useState } from "react";
import type { Shot } from "@/lib/nexon/record";
import { SHOT, SHOT_TYPES } from "@/lib/record/stats";

const FILTERS: { key: string; label: string }[] = [
  { key: "all", label: "전체" },
  ...Object.entries(SHOT_TYPES).map(([k, label]) => ({ key: k, label })),
  { key: "etc", label: "그 밖의 슛" },
];
const known = new Set(Object.keys(SHOT_TYPES).map(Number));

/** 하프 피치 슛 지도. shootDetail의 x(1에 가까울수록 상대 골대), y(좌우), type, result를 그대로 그린다. */
export function ShotMap({ shots }: { shots: Shot[] }) {
  const [filter, setFilter] = useState("all");
  const list = shots.filter((s) => filter === "all" || (filter === "etc" ? !known.has(s.type) : s.type === Number(filter)));
  const goals = list.filter((s) => s.result === SHOT.goal).length;
  // 빗나감 → 유효슛 → 골 순서로 그려 골이 위에 보이게
  const order = (r: number) => (r === SHOT.goal ? 2 : r === SHOT.onTarget ? 1 : 0);
  const drawn = [...list].filter((s) => s.x >= 0.5).sort((a, b) => order(a.result) - order(b.result));

  return (
    <div className="grid lg:grid-cols-[1.3fr_1fr] gap-8 items-start">
      <div>
        <div role="group" aria-label="슛 종류" className="shot-filter flex flex-wrap gap-2 text-[15px] font-bold">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}
            </button>
          ))}
        </div>
        <svg viewBox="-10 -24 700 559" className="mt-4 w-full max-w-[640px] bg-[#28804A]" role="img" aria-label="하프 피치 슛 지도">
          {Array.from({ length: 8 }, (_, i) => (
            <rect key={i} x={-10} y={-24 + i * 70} width={700} height={70} fill={i % 2 ? "#28804A" : "#2E8B4E"} />
          ))}
          <g fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="3">
            <rect x="0" y="0" width="680" height="525" />
            <rect x="138.5" y="0" width="403" height="165" />
            <rect x="248.5" y="0" width="183" height="55" />
            <rect x="303.4" y="-14" width="73.2" height="14" strokeOpacity=".9" />
            <path d="M267 165 A91.5 91.5 0 0 0 413 165" />
            <path d="M248.5 525 A91.5 91.5 0 0 1 431.5 525" />
          </g>
          <circle cx="340" cy="110" r="4" fill="#fff" fillOpacity=".7" />
          {drawn.map((s, i) => {
            const cx = s.y * 680;
            const cy = (1 - s.x) * 1050;
            if (s.result === SHOT.goal) return <circle key={i} cx={cx} cy={cy} r="9" fill="var(--lime)" stroke="var(--navy)" strokeWidth="2.5" />;
            if (s.result === SHOT.onTarget) return <path key={i} transform={`translate(${cx} ${cy})`} d="M0 -9 L8.5 7 L-8.5 7 Z" fill="#fff" stroke="var(--navy)" strokeWidth="2" />;
            return <path key={i} transform={`translate(${cx} ${cy})`} d="M-6 -6 L6 6 M6 -6 L-6 6" stroke="var(--navy)" strokeOpacity=".7" strokeWidth="3" />;
          })}
        </svg>
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[15px]" aria-label="범례">
          <li className="flex items-center gap-2">
            <svg width="24" height="24" viewBox="-12 -12 24 24" aria-hidden="true"><rect x="-12" y="-12" width="24" height="24" fill="#2E8B4E" /><circle r="7" fill="var(--lime)" stroke="var(--navy)" strokeWidth="2" /></svg>
            동그라미: 골
          </li>
          <li className="flex items-center gap-2">
            <svg width="24" height="24" viewBox="-12 -12 24 24" aria-hidden="true"><rect x="-12" y="-12" width="24" height="24" fill="#2E8B4E" /><path d="M0 -7 L7 6 L-7 6 Z" fill="#fff" stroke="var(--navy)" strokeWidth="1.5" /></svg>
            세모: 유효슛(못 넣음)
          </li>
          <li className="flex items-center gap-2">
            <svg width="24" height="24" viewBox="-12 -12 24 24" aria-hidden="true"><rect x="-12" y="-12" width="24" height="24" fill="#2E8B4E" /><path d="M-5 -5 L5 5 M5 -5 L-5 5" stroke="var(--navy)" strokeWidth="2.5" /></svg>
            엑스: 빗나감
          </li>
        </ul>
      </div>
      <div className="lg:pt-10">
        <p className="num text-[40px] leading-tight font-bold" aria-live="polite">슛 {list.length}개, 골 {goals}개</p>
        <p className="text-muted">
          {list.length > 0 ? `슛 10개를 차면 ${((goals / list.length) * 10).toFixed(1)}개가 골이 됐어요.` : "이 종류의 슛은 아직 없어요."}
        </p>
      </div>
    </div>
  );
}
