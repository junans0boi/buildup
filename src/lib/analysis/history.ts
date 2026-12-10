import type { PlayerLine } from "../nexon/record";
import { summarize, type Played } from "../record/stats";
import { formationOf } from "./diagnose";

/** spPosition 28 = 교체 선수(meta spposition "SUB"). */
export const SUB = 28;
/** 조합 순위에 넣는 최소 판 수. shortcut: 비공식 기준값. 표본이 쌓이면 다시 정한다. */
export const MIN_LINEUP_GAMES = 3;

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

export type Change = { kind: "in"; spId: number; grade: number } | { kind: "out"; spId: number; grade: number } | { kind: "grade"; spId: number; from: number; grade: number };

/** 앞 스쿼드 → 뒤 스쿼드에서 들어온 카드, 빠진 카드, 강화가 바뀐 카드. 같은 카드(spId)면 강화 변화로 본다. */
export function diffLineup(prev: PlayerLine[], next: PlayerLine[]): Change[] {
  const a = new Map(startersOf(prev).map((p) => [p.spId, p.grade]));
  const b = new Map(startersOf(next).map((p) => [p.spId, p.grade]));
  const out: Change[] = [];
  for (const [spId, grade] of b) {
    const from = a.get(spId);
    if (from === undefined) out.push({ kind: "in", spId, grade });
    else if (from !== grade) out.push({ kind: "grade", spId, from, grade });
  }
  for (const [spId, grade] of a) if (!b.has(spId)) out.push({ kind: "out", spId, grade });
  return out;
}

export interface Period {
  key: string;
  /** 이 기간 첫 경기·마지막 경기(ISO 날짜) */
  from: string;
  to: string;
  /** 이 기간 마지막 경기의 선발(포지션 순) */
  starters: PlayerLine[];
  /** 앞 기간과 달라진 점. 첫 기간은 빈 배열. */
  changes: Change[];
  /** 이 기간에 쓴 포메이션(추정)과 판 수, 많은 순 */
  formations: { name: string; count: number }[];
  record: ReturnType<typeof summarize>;
}

/**
 * 스쿼드 히스토리: 날짜순으로 놓고, 선발 카드·강화가 바뀔 때마다 새 기간(컷)을 연다. 결과는 최근 기간이 먼저.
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
    .map((g, i) => {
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
        changes: i === 0 ? [] : diffLineup(groups[i - 1].at(-1)!.me.players, g[0].me.players),
        formations: [...f].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
        record: summarize(g),
      };
    })
    .reverse();
}

/** 같은 선발 조합(카드·강화)을 기간과 상관없이 모아 승률 순으로. MIN_LINEUP_GAMES판 미만은 뺀다. */
export function bestLineups(periods: Period[], top = 3) {
  const m = new Map<string, Period[]>();
  for (const p of periods) m.set(p.key, [...(m.get(p.key) ?? []), p]);
  return [...m.values()]
    .map((ps) => {
      const games = ps.reduce((a, p) => a + p.record.total, 0);
      const wins = ps.reduce((a, p) => a + p.record.win, 0);
      const draws = ps.reduce((a, p) => a + p.record.draw, 0);
      return { starters: ps[0].starters, games, wins, draws, lose: games - wins - draws, winRate: Math.round((wins / games) * 100) };
    })
    .filter((x) => x.games >= MIN_LINEUP_GAMES)
    .sort((a, b) => b.winRate - a.winRate || b.games - a.games)
    .slice(0, top);
}
