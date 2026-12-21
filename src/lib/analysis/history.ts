import type { PlayerLine } from "../nexon/record";
import { summarize, type Played } from "../record/stats";
import { formationOf } from "./diagnose";

/** spPosition 28 = 교체 선수(meta spposition "SUB"). */
export const SUB = 28;

/** 선발 11명을 포지션 번호 순(GK 0부터)으로. */
export const startersOf = (players: PlayerLine[]) => players.filter((p) => p.position !== SUB).sort((a, b) => a.position - b.position);

/**
 * 스쿼드를 가르는 키: 선발 선수 카드(spId)와 강화(grade). 자리만 옮긴 경우는 같은 스쿼드로 본다(포메이션은 따로 센다).
 * 선발이 11명이 아니면(몰수패 쪽은 선수 기록이 비어 온다) null.
 */
export function lineupKey(players: PlayerLine[]): string | null {
  const s = startersOf(players);
  return s.length === 11 ? s.map((p) => `${p.spId}:${p.grade}`).sort().join(",") : null;
}

export interface Period {
  key: string;
  /** 이 기간 첫 경기·마지막 경기(ISO 날짜) */
  from: string;
  to: string;
  /** 이 기간 마지막 경기의 선발(포지션 순) */
  starters: PlayerLine[];
  /** 이 기간에 쓴 포메이션(추정)과 판 수, 많은 순 */
  formations: { name: string; count: number }[];
  record: ReturnType<typeof summarize>;
}

/**
 * 스쿼드 기간: 날짜순으로 놓고, 선발 카드·강화가 바뀔 때마다 새 기간(컷)을 연다. 결과는 최근 기간이 먼저.
 * 몰수 등으로 내 선수 기록이 없는 경기는 뺀다.
 */
export function squadHistory(list: Played[]): Period[] {
  const games = list.filter((p) => lineupKey(p.me.players) !== null).sort((a, b) => a.match.date.localeCompare(b.match.date));
  const groups: Played[][] = [];
  for (const p of games) {
    const last = groups.at(-1);
    if (last && lineupKey(last[0].me.players) === lineupKey(p.me.players)) last.push(p);
    else groups.push([p]);
  }
  return groups
    .map((g) => {
      const end = g.at(-1)!;
      const f = new Map<string, number>();
      for (const p of g) {
        const name = formationOf(p.me.players) ?? "알 수 없음";
        f.set(name, (f.get(name) ?? 0) + 1);
      }
      return {
        key: lineupKey(g[0].me.players)!,
        from: g[0].match.date,
        to: end.match.date,
        starters: startersOf(end.me.players),
        formations: [...f].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
        record: summarize(g),
      };
    })
    .reverse();
}
