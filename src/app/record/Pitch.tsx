import Link from "next/link";
import type { PlayerLine } from "@/lib/nexon/record";

// 줄은 formationOf와 같은 구분(공격 20~27, 공격형 미드 17~19, 미드 12~16, 수비형 미드 9~11, 수비 1~8, GK 0). 줄 안에서는 왼쪽부터.
const LINES: [number, number][] = [[20, 27], [17, 19], [12, 16], [9, 11], [1, 8], [0, 0]];
const LEFT_TO_RIGHT = [8, 7, 6, 5, 4, 3, 2, 1, 11, 10, 9, 16, 15, 14, 13, 12, 19, 18, 17, 27, 22, 26, 25, 21, 24, 20, 23, 0];

/** 포지션 번호 → 색 계열. 0 GK, 1~8 수비, 9~19 미드, 20~27 공격. */
export const posClass = (p: number) => (p === 0 ? "gk" : p <= 8 ? "df" : p <= 19 ? "mf" : "fw");

/** 선발 11명을 줄별로 놓은 피치. 위가 공격, 아래가 골키퍼. 이름은 선수 상세로 간다. */
export function Pitch({ starters, name, positionNames }: { starters: PlayerLine[]; name: (spId: number) => string; positionNames: Map<number, string> }) {
  return (
    <div className="rc-pitch rounded-lg text-chalk p-4 space-y-4 [text-shadow:0_1px_2px_rgba(0,0,0,.6)]" aria-label="선발 배치">
      {LINES.map(([lo, hi]) => {
        const row = starters.filter((p) => p.position >= lo && p.position <= hi).sort((a, b) => LEFT_TO_RIGHT.indexOf(a.position) - LEFT_TO_RIGHT.indexOf(b.position));
        if (row.length === 0) return null;
        return (
          <ul key={lo} className="flex justify-around gap-2">
            {row.map((p) => (
              <li key={p.spId} className="text-center min-w-0 flex-1">
                <p><span className={`pos ${posClass(p.position)} [text-shadow:none]`}>{positionNames.get(p.position) ?? p.position}</span></p>
                <Link href={`/player/${p.spId}`} className="flex items-center justify-center min-h-11 text-[15px] font-bold break-keep underline-offset-4 hover:underline hover:text-amber">{name(p.spId)}</Link>
                <p className="num text-[15px] text-chalk/80">{p.grade}강</p>
              </li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}
