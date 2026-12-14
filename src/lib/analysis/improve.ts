import type { TeamColor } from "../datacenter/parse";
import type { PlayerLine } from "../nexon/record";
import type { RankerStats } from "../nexon/ranker";
import type { Played } from "../record/stats";
import { FULL_SAMPLE, groupOf, SCORE } from "../tier/tier";
import { GAP, MIN_SAMPLE, rankerKey, type RankerMap } from "./diagnose";
import { startersOf } from "./history";

/**
 * 성적 개선 루프(PLAN 15단계) (a): 교체할 선수, 대체 후보, 변화 처방.
 * 선수마다 같은 카드·같은 포지션 랭커 평균(ranker_stat)과 비교하고, 랭커 기록이 모자라면 우리 팀 같은 줄(공격·미드·수비) 다른 선수 평균과 비교한다.
 * 지표는 Open API 경기 상세의 선수 기록에 있는 것만: 평점, 슛 대비 골, 패스 성공률, 드리블 성공률, 경기당 태클 성공.
 * 평점은 랭커 통계에 없어 늘 팀 같은 줄과 비교한다. 골키퍼는 비교할 지표가 없어 뺀다.
 */

/**
 * shortcut: 비공식 임계치. 근거 자료 없이 정한 값이다(diagnose.ts의 GAP·MIN_SAMPLE과 같은 성격). 표본이 쌓이면 다시 정한다.
 * - 선발 출전이 MIN_PLAYER_GAMES보다 적으면 "판단 보류".
 * - 랭커 기록이 있는 출전이 MIN_PLAYER_GAMES 이상이면 랭커와, 아니면 팀 같은 줄과 비교한다.
 * - 가장 나쁜 지표가 기준보다 GAP 넘게 나쁜 선수만 교체 후보로 올린다. 많아야 MAX_REPLACE명.
 * - 포지션 이동은 다른 자리에서 MIN_MOVE_GAMES판 이상 뛰고 평점이 더 좋았을 때만 권한다.
 */
export const MIN_PLAYER_GAMES = 5;
export const MAX_REPLACE = 3;
export const MAX_CANDIDATES = 3;
export const MIN_MOVE_GAMES = 3;

export type Line = "공격" | "미드" | "수비";
export const lineOf = (position: number): Line | null => (position >= 20 && position <= 27 ? "공격" : position >= 9 && position <= 19 ? "미드" : position >= 1 && position <= 8 ? "수비" : null);

type Key = "rating" | "finishing" | "passRate" | "dribbleRate" | "tackles";
const round1 = (v: number) => Math.round(v * 10) / 10;
const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);
const ratio = (a: number, b: number) => (b > 0 ? round1((a / b) * 100) : null);

interface Spec {
  label: string;
  unit: "%" | "점" | "개";
  sampleLabel: string;
  min: number;
  /** 이 출전에 값이 있나(패스·태클은 옛 캐시에 없다) */
  has: (x: PlayerLine) => boolean;
  /** 내 값과 표본 */
  mine: (xs: PlayerLine[]) => { v: number | null; n: number };
  /** 랭커 경기당 평균들 → 같은 척도의 값. 랭커 통계에 없는 지표는 없음. */
  rk?: (rs: RankerStats[]) => number | null;
}
const always = () => true;
const SPECS: Record<Key, Spec> = {
  rating: { label: "평점", unit: "점", sampleLabel: "출전", min: MIN_PLAYER_GAMES, has: always, mine: (xs) => ({ v: xs.length ? round1(sum(xs, (x) => x.rating) / xs.length) : null, n: xs.length }) },
  finishing: { label: "슛 대비 골", unit: "%", sampleLabel: "슛", min: MIN_SAMPLE, has: always, mine: (xs) => ({ v: ratio(sum(xs, (x) => x.goal), sum(xs, (x) => x.shoot)), n: sum(xs, (x) => x.shoot) }), rk: (rs) => ratio(sum(rs, (r) => r.goal), sum(rs, (r) => r.shoot)) },
  passRate: { label: "패스 성공률", unit: "%", sampleLabel: "패스 시도", min: MIN_SAMPLE, has: (x) => x.passTry !== undefined && x.passSuccess !== undefined, mine: (xs) => ({ v: ratio(sum(xs, (x) => x.passSuccess!), sum(xs, (x) => x.passTry!)), n: sum(xs, (x) => x.passTry!) }), rk: (rs) => ratio(sum(rs, (r) => r.passSuccess), sum(rs, (r) => r.passTry)) },
  dribbleRate: { label: "드리블 성공률", unit: "%", sampleLabel: "드리블 시도", min: MIN_SAMPLE, has: always, mine: (xs) => ({ v: ratio(sum(xs, (x) => x.dribbleSuccess), sum(xs, (x) => x.dribbleTry)), n: sum(xs, (x) => x.dribbleTry) }), rk: (rs) => ratio(sum(rs, (r) => r.dribbleSuccess), sum(rs, (r) => r.dribbleTry)) },
  tackles: { label: "경기당 태클 성공", unit: "개", sampleLabel: "출전", min: MIN_PLAYER_GAMES, has: (x) => x.tackle !== undefined, mine: (xs) => ({ v: xs.length ? round1(sum(xs, (x) => x.tackle!) / xs.length) : null, n: xs.length }), rk: (rs) => (rs.length ? round1(sum(rs, (r) => r.tackle) / rs.length) : null) },
};
const KEYS = Object.keys(SPECS) as Key[];

export interface PlayerMetric {
  key: Key;
  label: string;
  unit: Spec["unit"];
  me: number;
  base: number;
  /** "랭커" = 같은 카드·같은 포지션 랭커 평균, 그 밖은 우리 팀 같은 줄 */
  basis: "랭커" | Line;
  /** 이 지표에 쓴 출전 수(판 수) */
  games: number;
  sample: number;
  sampleLabel: string;
  /** (나 - 기준) / 기준. -면 기준보다 나쁘다. */
  gap: number;
}
export interface PlayerCheck {
  spId: number;
  /** 마지막 경기의 자리와 강화 */
  position: number;
  grade: number;
  line: Line;
  /** 끝까지 한 경기의 선발 출전 수 */
  games: number;
  /** 랭커 기록이 있는 출전 수 */
  rankerGames: number;
  metrics: PlayerMetric[];
  /** 기준보다 가장 많이 밀리는 지표. 판단 보류거나 비교할 지표가 없으면 null. */
  worst: PlayerMetric | null;
  held: boolean;
  /** 자리별 선발 출전과 평균 평점(포지션 이동 처방에 쓴다) */
  byPosition: { position: number; games: number; rating: number }[];
}

const real = (list: Played[]) => list.filter((p) => p.me.endType === 0 && p.opp.endType === 0);

function metricOf(key: Key, mine: PlayerLine[], base: { lines: PlayerLine[] } | { ranker: { x: PlayerLine; r: RankerStats }[] }, basis: PlayerMetric["basis"]): PlayerMetric | null {
  const s = SPECS[key];
  let me: { v: number | null; n: number }, b: number | null, games: number;
  if ("ranker" in base) {
    if (!s.rk) return null;
    const hits = base.ranker.filter((h) => s.has(h.x));
    me = s.mine(hits.map((h) => h.x));
    b = s.rk(hits.map((h) => h.r));
    games = hits.length;
  } else {
    const xs = mine.filter(s.has);
    me = s.mine(xs);
    const other = s.mine(base.lines.filter(s.has));
    b = other.n >= s.min ? other.v : null;
    games = xs.length;
  }
  if (me.v === null || b === null || b === 0 || me.n < s.min) return null;
  return { key, label: s.label, unit: s.unit, me: me.v, base: b, basis, games, sample: me.n, sampleLabel: s.sampleLabel, gap: (me.v - b) / b };
}

/** 마지막으로 끝까지 한 경기의 선발 11명(포지션 순). 없으면 빈 배열. */
export function lastLineup(list: Played[]): PlayerLine[] {
  const last = real(list).filter((p) => startersOf(p.me.players).length === 11).sort((a, b) => b.match.date.localeCompare(a.match.date))[0];
  return last ? startersOf(last.me.players) : [];
}

/**
 * 마지막으로 끝까지 한 경기의 선발(골키퍼 제외)을 최근 경기 전체 기록으로 진단한다. 같은 카드는 강화가 달라도 한 선수로 센다.
 * 몰수 경기는 뺀다.
 */
export function playerChecks(list: Played[], ranker: RankerMap): PlayerCheck[] {
  const last = lastLineup(list);
  const apps = real(list).flatMap((p) => startersOf(p.me.players));
  return last.flatMap((now): PlayerCheck[] => {
    const line = lineOf(now.position);
    if (!line) return [];
    const mine = apps.filter((x) => x.spId === now.spId);
    const hits = mine.flatMap((x) => {
      const r = ranker.get(rankerKey(x.spId, x.position));
      return r ? [{ x, r }] : [];
    });
    const team = apps.filter((x) => x.spId !== now.spId && lineOf(x.position) === line);
    const useRanker = hits.length >= MIN_PLAYER_GAMES;
    const held = mine.length < MIN_PLAYER_GAMES;
    const metrics = held ? [] : KEYS.flatMap((k) => {
      const m = (useRanker && SPECS[k].rk ? metricOf(k, mine, { ranker: hits }, "랭커") : null) ?? metricOf(k, mine, { lines: team }, line);
      return m ? [m] : [];
    });
    const worst = metrics.length ? metrics.reduce((a, m) => (m.gap < a.gap ? m : a)) : null;
    const pos = new Map<number, PlayerLine[]>();
    for (const x of mine) pos.set(x.position, [...(pos.get(x.position) ?? []), x]);
    const byPosition = [...pos].map(([position, xs]) => ({ position, games: xs.length, rating: round1(sum(xs, (x) => x.rating) / xs.length) })).sort((a, b) => b.games - a.games);
    return [{ spId: now.spId, position: now.position, grade: now.grade, line, games: mine.length, rankerGames: hits.length, metrics, worst, held, byPosition }];
  });
}

/** 교체 우선순위(가장 나쁜 지표가 기준보다 GAP 넘게 나쁜 순, 많아야 MAX_REPLACE명)와 판단 보류 선수. */
export function pickReplacements(checks: PlayerCheck[]) {
  const replace = checks.filter((c) => c.worst && c.worst.gap < -GAP).sort((a, b) => a.worst!.gap - b.worst!.gap).slice(0, MAX_REPLACE);
  return { replace, held: checks.filter((c) => c.held) };
}

const fmt = (unit: Spec["unit"], v: number) => (unit === "%" ? `${v}%` : unit === "점" ? `${v}점` : `${v}개`);
// 숫자 뒤 조사: %·개는 "로", 점은 "으로"
const ro = (unit: Spec["unit"]) => (unit === "점" ? "으로" : "로");
export const baseLabel = (m: Pick<PlayerMetric, "basis">) => (m.basis === "랭커" ? "같은 카드·포지션 랭커 평균" : `우리 팀 ${m.basis} 평균`);
export const metricValue = (m: Pick<PlayerMetric, "unit">, v: number) => fmt(m.unit, v);

/** 근거 문장. 예: "손흥민의 패스 성공률 71%로 같은 카드·포지션 랭커 평균 82%보다 낮아요(12경기, 패스 시도 240번)." */
export function reasonText(name: string, m: PlayerMetric) {
  const sample = m.sampleLabel === "출전" ? "" : `, ${m.sampleLabel} ${m.sample}번`;
  return `${name}의 ${m.label} ${fmt(m.unit, m.me)}${ro(m.unit)} ${baseLabel(m)} ${fmt(m.unit, m.base)}보다 낮아요(${m.games}경기${sample}).`;
}

export interface RankerRow {
  spid: number;
  position: number;
  matchCount: number;
  stats: RankerStats;
}
export interface Candidate {
  spid: number;
  position: number;
  matchCount: number;
  /** 고른 지표의 랭커 값(점수 기준이면 경기당 점수) */
  value: number;
  /** 주 팀컬러를 지키나. true 유지, false 깨짐(바꿀 선수는 가졌는데 후보는 없음), null 상관없음·모름. */
  keepsColor: boolean | null;
}

/** 팀컬러 데이터: 카드별 팀컬러(데이터센터에서 아직 못 받았으면 null·없음). */
export type ColorMap = Map<number, TeamColor[] | null>;

/**
 * 선발이 가장 많이 공유하는 소속 팀컬러(클럽·국가 등, kind "belong"). 2명 미만이 가진 팀컬러는 주 팀컬러로 보지 않는다.
 * shortcut: 팀컬러 발동 인원·단계(넥슨 규칙)는 모른다. "가장 많이 겹치는 소속"으로만 본다. 규칙 데이터를 받으면 발동 단계로 바꾼다.
 */
export function mainTeamColor(lineup: number[], colors: ColorMap): { id: number; name: string; count: number } | null {
  const m = new Map<number, { id: number; name: string; count: number }>();
  for (const spid of lineup) for (const t of colors.get(spid) ?? []) {
    if (t.kind !== "belong") continue;
    const e = m.get(t.id) ?? { id: t.id, name: t.name, count: 0 };
    e.count++;
    m.set(t.id, e);
  }
  const best = [...m.values()].sort((a, b) => b.count - a.count)[0];
  return best && best.count >= 2 ? best : null;
}
const hasColor = (colors: ColorMap, spid: number, id: number) => colors.get(spid)?.some((t) => t.id === id) ?? null;

/**
 * 대체 후보: 같은 포지션에서 랭커가 20경기를 채워 쓴 카드 중, 약했던 지표가 높은 순으로 MAX_CANDIDATES명.
 * 지금 선발에 있는 카드는 뺀다. 약했던 지표가 랭커 통계에 없으면(평점) 랭커 기록이 있는 다른 약한 지표를,
 * 그것도 없으면 선수 티어와 같은 포지션 점수(SCORE)를 쓴다. 선발의 주 팀컬러(mainTeamColor)를 지키는 후보를 앞에 둔다.
 * 금액대(강화)는 여기서 정하지 않는다: 시세는 고른 선수만 받으므로 화면에서 closestGrade로 찾는다.
 * shortcut: 랭커 사용률은 Open API에 없어 "20경기를 채운 카드"를 "랭커가 쓰는 카드"로 본다(tier.ts와 같은 한계). 포지션은 번호가 같은 자리만 본다.
 */
export function candidatesFor(check: PlayerCheck, rows: RankerRow[], lineup: number[], colors: ColorMap = new Map()): { by: { label: string; unit: Spec["unit"]; me: number | null; games: number }; color: { id: number; name: string; count: number } | null; list: Candidate[] } {
  const color = mainTeamColor(lineup, colors);
  const mine = color ? hasColor(colors, check.spId, color.id) : null;
  // 주 팀컬러를 지키는 후보 먼저, 모르는 후보, 깨는 후보 순
  const order = (c: Candidate) => (c.keepsColor === false ? 2 : c.keepsColor === null ? 1 : 0);
  const weak = check.metrics.filter((m) => SPECS[m.key].rk && m.gap < 0).sort((a, b) => a.gap - b.gap)[0];
  const group = groupOf(check.position);
  const score = group ? SCORE[group] : null;
  const of = (r: RankerRow): number | null => (weak ? SPECS[weak.key].rk!([r.stats]) : score ? round1(score.of(r.stats)) : null);
  const list = rows
    .filter((r) => r.position === check.position && r.matchCount >= FULL_SAMPLE && !lineup.includes(r.spid))
    // 슛이 경기당 1개도 안 되는 카드의 결정력은 우연이 커서 뺀다
    .filter((r) => !(weak?.key === "finishing" && r.stats.shoot < 1))
    .flatMap((r) => {
      const value = of(r);
      if (value === null || (weak && value <= weak.me)) return [];
      const has = color ? hasColor(colors, r.spid, color.id) : null;
      const keepsColor = has === true ? true : mine === true && has === false ? false : null;
      return [{ spid: r.spid, position: r.position, matchCount: r.matchCount, value, keepsColor }];
    })
    .sort((a, b) => order(a) - order(b) || b.value - a.value)
    .slice(0, MAX_CANDIDATES);
  const by = weak ? { label: weak.label, unit: weak.unit, me: weak.me, games: weak.games } : { label: score ? `경기당 ${score.label}` : "", unit: "개" as const, me: null, games: 0 };
  return { by, color, list };
}

/**
 * shortcut: 비공식 값. 바꿀 선수 시세의 ±PRICE_BAND 안을 "비슷한 금액대"로 본다.
 * 시세 요청 상한: 후보 한 장당 강화 MAX_PROBES번까지만 묻는다. "이 선수 바꾸기" 한 번에 최대 1 + MAX_CANDIDATES × MAX_PROBES = 13건
 * (price.ts MAX_KEYS 30 안, 하루 상한 500건 중). 넘으면 그때까지 받은 강화 중 가장 가까운 것을 쓴다. 요청이 모자라면 MAX_PROBES부터 줄인다.
 */
export const PRICE_BAND = 0.3;
export const MAX_PROBES = 4;
export const MAX_GRADE = 13;
export type Probe = { ask: number } | { grade: number; price: number; inBand: boolean } | { none: true };

/**
 * 목표 금액(바꿀 선수의 지금 강화 시세)에 가장 가까운 후보 강화를 찾는다. 강화가 높을수록 비싸다고 보고 이분 탐색한다.
 * known: 이미 받은 이 후보의 강화별 시세(거래 없음은 null). 다음에 물을 강화가 있으면 { ask }, 끝났으면 결과.
 */
export function closestGrade(target: number, known: Map<number, number | null>, start: number): Probe {
  let lo = 1, hi = MAX_GRADE, g = Math.min(MAX_GRADE, Math.max(1, start)), asked = 0;
  while (lo <= hi) {
    if (!known.has(g)) {
      if (asked < MAX_PROBES) return { ask: g };
      break;
    }
    asked++;
    const p = known.get(g);
    if (p == null || p === target) break; // 거래가 없으면 더 찾지 않는다
    if (p < target) lo = g + 1;
    else hi = g - 1;
    g = Math.floor((lo + hi) / 2);
  }
  const best = [...known].flatMap(([grade, price]) => (price == null ? [] : [{ grade, price }])).sort((a, b) => Math.abs(a.price - target) - Math.abs(b.price - target))[0];
  return best ? { ...best, inBand: Math.abs(best.price - target) <= target * PRICE_BAND } : { none: true };
}

/** 교체 말고 해 볼 수 있는 변화. 포지션 이동은 실제 기록이 있을 때만, 나머지는 일반적인 요령(비공식). */
export function alternatives(check: PlayerCheck, positionName: (p: number) => string): string[] {
  const out: string[] = [];
  const here = check.byPosition.find((b) => b.position === check.position);
  const better = check.byPosition.filter((b) => b.position !== check.position && b.games >= MIN_MOVE_GAMES && (!here || b.rating > here.rating)).sort((a, b) => b.rating - a.rating)[0];
  if (better) out.push(`포지션 이동: ${positionName(better.position)} 자리에서는 평점 ${better.rating}점(${better.games}경기)이었어요${here ? `. 지금 자리(${positionName(check.position)})는 ${here.rating}점(${here.games}경기)이에요` : ""}. 그 자리로 옮겨 보세요.`);
  if (check.grade < 8) out.push(`강화: 지금 ${check.grade}강이에요. 교체가 부담되면 같은 카드를 강화해 능력치를 올리는 방법도 있어요.`);
  const tip = check.worst ? FORMATION_TIP[check.worst.key][check.line] : null;
  if (tip) out.push(`포메이션: ${tip}`);
  return out;
}

const FORMATION_TIP: Record<Key, Partial<Record<Line, string>>> = {
  rating: { 공격: "공격수를 둘로 늘려 부담을 나눠 보세요.", 미드: "미드필더를 한 명 더 두는 포메이션으로 바꿔 보세요.", 수비: "수비형 미드필더를 하나 두어 수비 앞을 막아 보세요." },
  finishing: { 공격: "투톱으로 바꿔 박스 안 슛 기회를 늘려 보세요.", 미드: "공격형 미드 대신 공격수를 하나 더 둬서 슛을 공격수에게 맡겨 보세요." },
  passRate: { 미드: "미드필더 사이 거리가 가까운 포메이션(예: 4-2-3-1)으로 짧은 패스 길을 늘려 보세요.", 수비: "수비형 미드필더를 둘로 늘려 뒤에서 받아 줄 선수를 만들어 보세요.", 공격: "원톱보다 공격형 미드를 받쳐 주는 포메이션으로 바꿔 보세요." },
  dribbleRate: { 공격: "윙어 대신 중앙 공격수를 늘려 드리블보다 패스로 풀어 보세요.", 미드: "드리블보다 패스로 푸는 짧은 간격의 포메이션으로 바꿔 보세요." },
  tackles: { 수비: "수비형 미드필더를 하나 더 두거나 백5로 바꿔 수비 숫자를 늘려 보세요.", 미드: "수비형 미드필더를 둘로 늘려 보세요." },
};
