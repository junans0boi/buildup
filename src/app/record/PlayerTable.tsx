import Link from "next/link";
import type { PlayerStat } from "@/lib/record/stats";

/** 내 선수별 성적표. 계산은 playerStats(순수 함수), 여기서는 그리기만 한다. */
export function PlayerTable({ rows, name, positionNames }: { rows: PlayerStat[]; name: (spId: number) => string; positionNames: Map<number, string> }) {
  if (rows.length === 0) return <p className="mt-4 text-mute">선수 기록이 있는 경기가 없어요.</p>;
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[15px]">
        <thead className="text-mute">
          <tr className="border-b border-rule">
            <th className="py-2 font-semibold">선수</th>
            <th className="font-semibold">주 자리</th>
            <th className="font-semibold text-right">출전</th>
            <th className="font-semibold text-right">승률</th>
            <th className="font-semibold text-right">골</th>
            <th className="font-semibold text-right">도움</th>
            <th className="font-semibold text-right">평균 평점</th>
            <th className="font-semibold text-right">슛 (유효)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.spId} className={`border-b border-rule last:border-b-0 ${r.apps < 3 ? "text-mute" : ""}`}>
              <td className="font-semibold"><Link href={`/player/${r.spId}`} className="inline-flex items-center min-h-11 underline-offset-4 hover:underline">{name(r.spId)}</Link></td>
              <td>{r.position === 28 ? "교체" : (positionNames.get(r.position) ?? r.position)}</td>
              <td className="num text-right">{r.apps}</td>
              <td className="num text-right">{r.winRate}%</td>
              <td className="num text-right">{r.goals}</td>
              <td className="num text-right">{r.assists}</td>
              <td className="num text-right font-bold text-amber">{r.rating.toFixed(1)}</td>
              <td className="num text-right">{r.shots} ({r.effective})</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
