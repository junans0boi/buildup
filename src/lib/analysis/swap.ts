import type { PlayerLine } from "../nexon/record";
import type { RankerStats } from "../nexon/ranker";
import { summarize, type Played } from "../record/stats";
import { rankerKey, type RankerMap } from "./diagnose";
import { lineupKey, startersOf } from "./history";
import { lineOf } from "./improve";

/** 새 선수가 이만큼 선발로 뛰어야 판정한다(PLAN 15단계 5). shortcut: 비공식 기준값. 표본이 쌓이면 다시 정한다. */
export const MIN_SWAP_GAMES = 10;
/** 이만큼 쌓이면 꽤 믿을 만하다고 본다("N판 더 하면 30판"). shortcut: 비공식 기준값. */
export const SOLID_GAMES = 30;
/** 한쪽이라도 이보다 적게 뛰면 비교가 의미 없어 목록 맨 뒤로 보내고 흐리게 한다. shortcut: 비공식 기준값. */
export const MIN_SHOWN_GAMES = 3;
/** 차이로 치는 폭: 비율 지표는 5%p, 나머지는 큰 값의 5%. shortcut: 비공식 기준값. */
const SAME_PP = 5;
const SAME_REL = 0.05;

export type SwapKey = "finishing" | "onTarget" | "points" | "rating" | "dribble" | "pass" | "tackles" | "teamFor" | "teamAgainst";
type Team = ReturnType<typeof summarize>;
interface Def {
  label: string;
  unit: "%" | "";
  lowBetter?: boolean;
  of: (xs: PlayerLine[], team: Team) => number | null;
  /** 같은 카드·포지션 랭커 경기당 평균에서 같은 척도 값. 랭커 통계에 없으면 없음. */
  rk?: (r: RankerStats) => number | null;
}

const sum = (xs: PlayerLine[], f: (x: PlayerLine) => number) => xs.reduce((a, x) => a + f(x), 0);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);
const per = (xs: PlayerLine[], f: (x: PlayerLine) => number, digits: number) => (xs.length ? Number((sum(xs, f) / xs.length).toFixed(digits)) : null);
const passed = (xs: PlayerLine[]) => xs.filter((x) => x.passTry !== undefined && x.passSuccess !== undefined);
const tackled = (xs: PlayerLine[]) => xs.filter((x) => x.tackle !== undefined);

export const DEFS: Record<SwapKey, Def> = {
  // 슛이 경기당 1개도 안 되면 결정력은 우연이 커서 뺀다(improve.ts와 같은 규칙)
  finishing: { label: "결정력", unit: "%", of: (xs) => (sum(xs, (x) => x.shoot) < xs.length ? null : pct(sum(xs, (x) => x.goal), sum(xs, (x) => x.shoot))), rk: (r) => (r.shoot < 1 ? null : pct(r.goal, r.shoot)) },
  onTarget: { label: "유효슛 비율", unit: "%", of: (xs) => pct(sum(xs, (x) => x.effectiveShoot), sum(xs, (x) => x.shoot)), rk: (r) => pct(r.effectiveShoot, r.shoot) },
  points: { label: "경기당 골+도움", unit: "", of: (xs) => per(xs, (x) => x.goal + x.assist, 2), rk: (r) => Number((r.goal + r.assist).toFixed(2)) },
  rating: { label: "평점", unit: "", of: (xs) => per(xs, (x) => x.rating, 1) },
  dribble: { label: "드리블 성공", unit: "%", of: (xs) => pct(sum(xs, (x) => x.dribbleSuccess), sum(xs, (x) => x.dribbleTry)), rk: (r) => pct(r.dribbleSuccess, r.dribbleTry) },
  pass: { label: "패스 성공", unit: "%", of: (xs) => pct(sum(passed(xs), (x) => x.passSuccess!), sum(passed(xs), (x) => x.passTry!)), rk: (r) => pct(r.passSuccess, r.passTry) },
  tackles: { label: "경기당 태클", unit: "", of: (xs) => per(tackled(xs), (x) => x.tackle!, 1), rk: (r) => Number(r.tackle.toFixed(1)) },
  teamFor: { label: "팀 득점", unit: "", of: (_, t) => t.avgFor },
  teamAgainst: { label: "팀 실점", unit: "", lowBetter: true, of: (_, t) => t.avgAgainst },
};

/** 자리 줄별 보여 줄 지표. 맨 앞이 기본 목표 지표(실험 기록이 없을 때). */
const LINE_KEYS: Record<"공격" | "미드" | "수비" | "GK", SwapKey[]> = {
  공격: ["finishing", "rating", "points", "onTarget", "dribble", "pass", "teamFor", "teamAgainst"],
  미드: ["pass", "rating", "points", "dribble", "tackles", "teamFor", "teamAgainst"],
  수비: ["tackles", "rating", "pass", "teamAgainst", "teamFor"],
  GK: ["teamAgainst", "rating", "teamFor"],
};
export const keysFor = (position: number) => LINE_KEYS[lineOf(position) ?? "GK"];

export interface Row {
  key: SwapKey;
  label: string;
  unit: Def["unit"];
  /** a = 예전 선수, b = 지금 선수 */
  a: number | null;
  b: number | null;
  better: "a" | "b" | null;
  /**
   * 막대 길이(%): 큰 쪽이 100. 0부터 재면 평점 7.3·7.8처럼 차이가 안 보여서, 작은 값의 절반에서 잰다(7.3·7.8 → 88·100, 17%·27% → 46·100).
   * shortcut: 눈금 시작점은 비공식 값. 막대는 크기 비교용이고 정확한 값은 옆 숫자로 읽는다.
   */
  width: [number, number];
}

export interface Stint {
  spId: number;
  grade: number;
  /** 이 자리에 선발로 선 첫·마지막 경기(UTC 그대로, 화면에서 toKst) */
  from: string;
  to: string;
  games: number;
  record: Team;
}

export type Verdict = { kind: "wait"; left: number } | { kind: "good" | "same" | "bad" };

export interface Swap {
  position: number;
  /** player = 다른 카드로 바뀜, grade = 같은 카드 강화만 바뀜 */
  kind: "player" | "grade";
  before: Stint;
  now: Stint;
  goal: Row;
  /** 목표 지표를 사용자가 고른 실험 기록에서 받았나(아니면 자리별 기본 지표) */
  picked: boolean;
  /** 목표 지표를 뺀 나머지 지표 */
  rows: Row[];
  verdict: Verdict;
  /** 예전 선수 기록이 판정 기준보다 짧다(더 많은 판을 불러오면 길어진다) */
  beforeShort: boolean;
  /** 같은 경기에 함께 바뀐 다른 자리. 있으면 팀 기록은 섞인 값이다. */
  together: number[];
  /** SOLID_GAMES까지 남은 판(0이면 채움) */
  toSolid: number;
  /** 지금 카드의 같은 포지션 랭커 평균(목표 지표). 랭커 기록이 없으면 null. */
  ranker: number | null;
  /** 예전·지금 중 한쪽이 MIN_SHOWN_GAMES판 미만(목록 맨 뒤, 흐리게) */
  thin: boolean;
}

const isSame = (d: Def, a: number, b: number) => Math.abs(a - b) < (d.unit === "%" ? SAME_PP : Math.max(Math.abs(a), Math.abs(b)) * SAME_REL);

export function rowOf(key: SwapKey, a: number | null, b: number | null): Row {
  const d = DEFS[key];
  const better = a === null || b === null || isSame(d, a, b) ? null : (b > a) !== !!d.lowBetter ? "b" : "a";
  const max = Math.max(a ?? 0, b ?? 0);
  const floor = a === null || b === null ? 0 : Math.max(0, Math.min(a, b) / 2);
  const w = (v: number | null) => (v === null || max <= 0 ? 0 : max === floor ? 100 : Math.round(((v - floor) / (max - floor)) * 100));
  return { key, label: d.label, unit: d.unit, a, b, better, width: [w(a), w(b)] };
}

/** 목표 지표가 좋아지고 팀 승률이 SAME_PP 넘게 떨어지지 않으면 좋아짐. 목표 값이 없으면 팀 승률로 본다. */
export function verdictOf(goal: Row, winRate: [number | null, number | null], nowGames: number): Verdict {
  if (nowGames < MIN_SWAP_GAMES) return { kind: "wait", left: MIN_SWAP_GAMES - nowGames };
  const [wa, wb] = winRate;
  const team = wa === null || wb === null || Math.abs(wb - wa) < SAME_PP ? null : wb > wa ? "b" : "a";
  const dir = goal.a === null || goal.b === null ? team : goal.better;
  if (dir === "a") return { kind: "bad" };
  if (dir === "b" && team !== "a") return { kind: "good" };
  return { kind: "same" };
}

interface Span {
  spId: number;
  grade: number;
  played: Played[];
  lines: PlayerLine[];
}

/**
 * 교체 찾기: 지금(마지막 경기) 선발 11명 각각이 끊김 없이 선발로 뛴 구간의 시작을 찾는다. 시작이 불러온 경기 처음이면 교체 없음.
 * 그 시작 경기에서 선발 명단에 새로 들어온 선수만 교체로 보고, 같은 경기에 명단에서 빠진 선수(예전 선수)와 짝짓는다
 * (같은 자리 → 같은 줄 → 남은 순). 자리만 맞바꾼 것·포메이션만 바꾼 것은 명단이 같아서 교체가 아니다. 같은 카드 강화만 바뀌면 grade.
 * 선수 기록은 그 선수가 그 구간에 선 자리 모두의 기록이고, 지표 묶음은 지금 자리 기준. 몰수 등 선발 11명이 없는 경기는 뺀다.
 * 결과는 최근 교체가 먼저, 표본이 적은 것(thin)은 맨 뒤.
 * shortcut: 바로 앞 선수 한 명만 비교한다. A→B→A처럼 되돌리면 마지막 A의 구간만 본다. 여러 구간 합산이 필요해지면 바꾼다.
 */
export function positionSwaps(list: Played[], opts: { ranker?: RankerMap; goals?: Map<number, SwapKey> } = {}): Swap[] {
  const games = list.filter((p) => lineupKey(p.me.players) !== null).sort((a, b) => a.match.date.localeCompare(b.match.date));
  if (games.length < 2) return [];
  const xi = games.map((g) => new Map(startersOf(g.me.players).map((x) => [`${x.spId}:${x.grade}`, x])));
  const hasSp = (m: Map<string, PlayerLine>, spId: number) => [...m.values()].some((x) => x.spId === spId);
  /** end 경기에서 거꾸로, key가 끊김 없이 선발이던 첫 경기 순번 */
  const startOf = (key: string, end: number) => {
    let s = end;
    while (s > 0 && xi[s - 1].has(key)) s--;
    return s;
  };
  const span = (key: string, s: number, e: number): Span => {
    const out: Span = { spId: 0, grade: 0, played: [], lines: [] };
    for (let i = s; i <= e; i++) {
      const x = xi[i].get(key)!;
      [out.spId, out.grade] = [x.spId, x.grade];
      out.played.push(games[i]);
      // 선수 기록은 실제로 끝까지 한 경기만(playerStats와 같은 규칙)
      if (games[i].me.endType === 0 && games[i].opp.endType === 0) out.lines.push(x);
    }
    return out;
  };
  const last = games.length - 1;
  const pairs: { s: number; position: number; old: Span; cur: Span }[] = [];
  const entered = new Map<number, [string, PlayerLine][]>();
  for (const [key, x] of xi[last]) {
    const s = startOf(key, last);
    if (s === 0) continue;
    const prev = [...xi[s - 1]].find(([, y]) => y.spId === x.spId);
    if (prev) pairs.push({ s, position: x.position, old: span(prev[0], startOf(prev[0], s - 1), s - 1), cur: span(key, s, last) });
    else entered.set(s, [...(entered.get(s) ?? []), [key, x]]);
  }
  for (const [s, ins] of entered) {
    const outs = [...xi[s - 1]].filter(([k, y]) => !xi[s].has(k) && !hasSp(xi[s], y.spId));
    for (const [key, x] of ins) {
      const at = xi[s].get(key)!.position;
      const i = [outs.findIndex(([, y]) => y.position === at), outs.findIndex(([, y]) => lineOf(y.position) === lineOf(at)), outs.length ? 0 : -1].find((j) => j >= 0);
      if (i === undefined) continue;
      const [ok] = outs.splice(i, 1)[0];
      pairs.push({ s, position: x.position, old: span(ok, startOf(ok, s - 1), s - 1), cur: span(key, s, last) });
    }
  }
  return pairs
    .map(({ s, position, old, cur }) => {
      const [ta, tb] = [summarize(old.played), summarize(cur.played)];
      const keys = keysFor(position);
      const goalKey = opts.goals?.get(position) ?? keys[0];
      const row = (k: SwapKey) => rowOf(k, DEFS[k].of(old.lines, ta), DEFS[k].of(cur.lines, tb));
      const goal = row(goalKey);
      const rk = opts.ranker?.get(rankerKey(cur.spId, position));
      const stint = (r: Span, tm: Team): Stint => ({ spId: r.spId, grade: r.grade, from: r.played[0].match.date, to: r.played.at(-1)!.match.date, games: r.played.length, record: tm });
      return {
        position,
        kind: old.spId === cur.spId ? "grade" : "player",
        before: stint(old, ta),
        now: stint(cur, tb),
        goal,
        picked: opts.goals?.has(position) ?? false,
        rows: keys.filter((k) => k !== goalKey).map(row),
        verdict: verdictOf(goal, [ta.winRate, tb.winRate], cur.played.length),
        beforeShort: old.played.length < MIN_SWAP_GAMES,
        together: pairs.filter((o) => o.s === s && o.position !== position).map((o) => o.position),
        toSolid: Math.max(0, SOLID_GAMES - cur.played.length),
        ranker: rk && DEFS[goalKey].rk ? DEFS[goalKey].rk!(rk) : null,
        thin: Math.min(old.played.length, cur.played.length) < MIN_SHOWN_GAMES,
      } satisfies Swap;
    })
    .sort((a, b) => Number(a.thin) - Number(b.thin) || b.now.from.localeCompare(a.now.from) || a.position - b.position);
}
