import type { TeamColor } from "./parse";

/** 추정해 채운 항목. 실제로 받은 카드에는 inferred가 없다. */
export type InferredTeamColor = TeamColor & { inferred: true };
export interface Card { spid: number; teamColors: TeamColor[] | null }

const pidOf = (spid: number) => spid % 1_000_000;
const clsOf = (spid: number) => Math.floor(spid / 1_000_000);
const key = (t: TeamColor) => `${t.kind}:${t.id}`;

/**
 * 팀컬러가 빈 카드를 같은 선수(pid)의 실제 카드로 채운다.
 * 클럽·국가·관계는 선수마다 같고, 시즌 팀컬러만 시즌(class)마다 붙는다(2026-12-15 실데이터에서 한 장을 숨기고 맞혀 보니 96% 정확히 일치, 틀린 건 국가 항목).
 * 실제 카드가 2장 이상이면 공통 항목, 1장이면 그 카드에서 그 시즌 항목을 뺀 것에 대상 시즌의 시즌 항목을 더한다.
 * 실제 카드가 없는 선수는 채우지 않는다(대표 카드 1장을 받아야 한다).
 */
export function inferTeamColors(cards: Card[]): { fills: Map<number, InferredTeamColor[]>; needPids: Set<number> } {
  const real = cards.filter((c) => c.teamColors);
  const byPid = new Map<number, Card[]>();
  for (const c of real) (byPid.get(pidOf(c.spid)) ?? byPid.set(pidOf(c.spid), []).get(pidOf(c.spid))!).push(c);
  const items = new Map<string, TeamColor>();
  for (const c of real) for (const t of c.teamColors!) items.set(key(t), { id: t.id, name: t.name, kind: t.kind });

  const commonOf = (cs: Card[]) => new Set(cs[0].teamColors!.map(key).filter((k) => cs.every((c) => c.teamColors!.some((t) => key(t) === k))));

  // 시즌 항목: 실제 카드 2장 이상인 선수에서 공통이 아닌 항목 중, 그 시즌 카드 90% 이상(3장 이상)에 있는 것
  const seen = new Map<number, Map<string, number>>();
  const total = new Map<number, number>();
  for (const cs of byPid.values()) {
    if (cs.length < 2) continue;
    const common = commonOf(cs);
    for (const c of cs) {
      const cls = clsOf(c.spid);
      total.set(cls, (total.get(cls) ?? 0) + 1);
      const m = seen.get(cls) ?? seen.set(cls, new Map()).get(cls)!;
      for (const t of c.teamColors!) if (!common.has(key(t))) m.set(key(t), (m.get(key(t)) ?? 0) + 1);
    }
  }
  const season = new Map<number, Set<string>>();
  for (const [cls, m] of seen) {
    const n = total.get(cls)!;
    if (n >= 3) season.set(cls, new Set([...m].filter(([, k]) => k >= 0.9 * n).map(([k]) => k)));
  }

  const fills = new Map<number, InferredTeamColor[]>();
  const needPids = new Set<number>();
  for (const c of cards) {
    if (c.teamColors) continue;
    const rs = byPid.get(pidOf(c.spid));
    if (!rs) { needPids.add(pidOf(c.spid)); continue; }
    const base = rs.length >= 2 ? commonOf(rs) : new Set(rs[0].teamColors!.map(key).filter((k) => !season.get(clsOf(rs[0].spid))?.has(k)));
    const keys = new Set([...base, ...(season.get(clsOf(c.spid)) ?? [])]);
    fills.set(c.spid, [...keys].map((k) => ({ ...items.get(k)!, inferred: true })));
  }
  return { fills, needPids };
}
