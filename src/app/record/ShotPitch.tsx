import type { Shot } from "@/lib/nexon/record";
import { SHOT } from "@/lib/record/stats";

// 빗나감 → 유효슛 → 골 순서로 그려 골이 위에 보이게
const order = (r: number) => (r === SHOT.goal ? 2 : r === SHOT.onTarget ? 1 : 0);

/** 하프 피치 위 슛 표시. shootDetail의 x(1에 가까울수록 상대 골대), y(좌우)를 그대로 쓴다. 모양으로도 구분: 골 동그라미, 유효슛 세모, 빗나감 엑스. */
export function ShotPitch({ shots, label, className = "" }: { shots: Shot[]; label: string; className?: string }) {
  const drawn = shots.filter((s) => s.x >= 0.5).sort((a, b) => order(a.result) - order(b.result));
  return (
    <svg viewBox="-10 -24 700 559" className={`rc-pitch ${className}`} role="img" aria-label={label}>
      <g fill="none" stroke="var(--chalk)" strokeOpacity=".6" strokeWidth="3">
        <rect x="0" y="0" width="680" height="525" />
        <rect x="138.5" y="0" width="403" height="165" />
        <rect x="248.5" y="0" width="183" height="55" />
        <path d="M267 165 A91.5 91.5 0 0 0 413 165" />
        <path d="M248.5 525 A91.5 91.5 0 0 1 431.5 525" />
      </g>
      <rect x="303.4" y="-14" width="73.2" height="14" fill="var(--chalk)" />
      <circle cx="340" cy="110" r="4" fill="var(--chalk)" fillOpacity=".6" />
      {drawn.map((s, i) => <Mark key={i} result={s.result} x={s.y * 680} y={(1 - s.x) * 1050} />)}
    </svg>
  );
}

function Mark({ result, x, y }: { result: number; x: number; y: number }) {
  if (result === SHOT.goal) return <circle cx={x} cy={y} r="11" fill="var(--amber)" stroke="#1A1204" strokeWidth="3" />;
  if (result === SHOT.onTarget) return <path transform={`translate(${x} ${y})`} d="M0 -10 L9.5 8 L-9.5 8 Z" fill="var(--chalk)" stroke="var(--night)" strokeWidth="2.5" />;
  return <path transform={`translate(${x} ${y})`} d="M-6 -6 L6 6 M6 -6 L-6 6" stroke="var(--chalk)" strokeOpacity=".6" strokeWidth="3.5" />;
}

/** 범례. 슛 지도 아래에 둔다. counts가 있으면 개수도 적는다. */
export function ShotKey({ counts }: { counts?: { goal: number; on: number; off: number } }) {
  const n = (v: number | undefined) => (v === undefined ? "" : ` ${v}`);
  return (
    <ul className="rc-key" aria-label="범례">
      <li><svg width="18" height="18" viewBox="-12 -12 24 24" aria-hidden="true"><circle r="9" fill="var(--amber)" stroke="#1A1204" strokeWidth="2" /></svg>동그라미: 골{n(counts?.goal)}</li>
      <li><svg width="18" height="18" viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0 -9 L9 8 L-9 8 Z" fill="var(--chalk)" /></svg>세모: 유효슛(못 넣음){n(counts?.on)}</li>
      <li><svg width="18" height="18" viewBox="-12 -12 24 24" aria-hidden="true"><path d="M-6 -6 L6 6 M6 -6 L-6 6" stroke="var(--chalk)" strokeOpacity=".6" strokeWidth="3" /></svg>엑스: 빗나감{n(counts?.off)}</li>
    </ul>
  );
}

export const countShots = (shots: Shot[]) => ({
  goal: shots.filter((s) => s.result === SHOT.goal).length,
  on: shots.filter((s) => s.result === SHOT.onTarget).length,
  off: shots.filter((s) => s.result !== SHOT.goal && s.result !== SHOT.onTarget).length,
});
