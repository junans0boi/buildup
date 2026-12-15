import type { RankerStats } from "../nexon/ranker";
import { goalMinute, SHOT, summarize, type Played } from "../record/stats";

/**
 * 플레이 분석(PLAN 5단계). 기준은 두 가지다.
 * - "상대": 같은 경기에서 만난 상대들의 합계. 매칭이 비슷한 실력끼리 붙으므로 내 실력대의 기준으로 쓴다.
 * - "랭커": ranker_stat의 같은 선수·같은 포지션 경기당 평균(TOP 10,000 랭커).
 * 팀 단위 랭커 평균(패스 성공률 등)은 Open API에 없어서 만들지 않는다.
 */

export type Basis = "상대" | "랭커";
export interface Metric {
  key: MetricKey;
  label: string;
  me: number;
  base: number;
  basis: Basis;
  unit: "%" | "개";
  higherBetter: boolean;
  /** 판단에 쓴 표본 수(슛·시도·실점 수 등)와 그 이름 */
  sample: number;
  sampleLabel: string;
  /** 기준 대비 차이. +면 내가 좋고 -면 나쁘다. (나 - 기준) / 기준, 낮을수록 좋은 값은 부호를 뒤집는다. */
  gap: number;
}

/**
 * shortcut: 비공식 임계치. 근거 자료가 없어 정한 값이다. 표본이 쌓이면 사용자 분포(백분위)로 바꾼다.
 * - 기준보다 10% 넘게 나쁘면 약점, 10% 넘게 좋으면 장점.
 * - 표본(슛·시도·실점)이 MIN_SAMPLE보다 적으면 판단하지 않는다.
 * - 실제로 끝까지 한 경기가 MIN_GAMES보다 적으면 진단하지 않는다.
 */
export const GAP = 0.1;
export const MIN_SAMPLE = 10;
export const MIN_CONCEDED = 5;
export const MIN_GAMES = 5;
/** 랭커 비교는 랭커 기록이 있는 선수 출전이 이만큼은 돼야 한다(비공식). */
export const MIN_RANKER_APPEARANCES = 20;

const round1 = (v: number) => Math.round(v * 10) / 10;
const pct = (a: number, b: number) => (b === 0 ? null : Math.round((a / b) * 1000) / 10);
const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);

function make(key: MetricKey, me: number | null, base: number | null, sample: number, minSample: number, basis: Basis = "상대"): Metric | null {
  const d = DEFS[key];
  if (me === null || base === null || base === 0 || sample < minSample) return null;
  const raw = (me - base) / base;
  return { key, label: d.label, me, base, basis, unit: d.unit, higherBetter: d.higherBetter, sample, sampleLabel: d.sampleLabel, gap: d.higherBetter ? raw : -raw };
}

const lateShare = (goalMinutes: number[]) => ({ late: goalMinutes.filter((m) => m >= 75).length, all: goalMinutes.length });
const goalMinutesOf = (s: Played["me"]) => s.shots.filter((x) => x.result === SHOT.goal).map((x) => goalMinute(x.time));

/** 같은 경기 상대와 비교하는 팀 지표. 몰수 경기는 뺀다. */
export function teamMetrics(list: Played[]): Metric[] {
  const real = list.filter((p) => p.me.endType === 0 && p.opp.endType === 0);
  const me = real.map((p) => p.me);
  const op = real.map((p) => p.opp);
  const shots = (xs: typeof me) => sum(xs, (s) => s.shoot.total);
  const lateAgainst = lateShare(real.flatMap((p) => goalMinutesOf(p.opp)));
  const lateFor = lateShare(real.flatMap((p) => goalMinutesOf(p.me)));
  const boxGoals = (xs: typeof me) => sum(xs, (s) => s.shoot.goalInPenalty + s.shoot.goalOutPenalty);
  const outGoals = (xs: typeof me) => sum(xs, (s) => s.shoot.goalOutPenalty);
  const rate = (xs: typeof me, f: (s: (typeof me)[number]) => { try: number; success: number }) => pct(sum(xs, (s) => f(s).success), sum(xs, (s) => f(s).try));
  const n = real.length;
  return [
    make("finishing", pct(sum(me, (s) => s.goals), shots(me)), pct(sum(op, (s) => s.goals), shots(op)), shots(me), MIN_SAMPLE),
    make("onTarget", pct(sum(me, (s) => s.shoot.effective), shots(me)), pct(sum(op, (s) => s.shoot.effective), shots(op)), shots(me), MIN_SAMPLE),
    make("shotsPerGame", n ? round1(shots(me) / n) : null, n ? round1(shots(op) / n) : null, n, MIN_GAMES),
    make("passRate", rate(me, (s) => s.pass.total), rate(op, (s) => s.pass.total), sum(me, (s) => s.pass.total.try), MIN_SAMPLE),
    make("throughRate", rate(me, (s) => s.pass.through), rate(op, (s) => s.pass.through), sum(me, (s) => s.pass.through.try), MIN_SAMPLE),
    make("tackleRate", rate(me, (s) => ({ try: s.defence.tackleTry, success: s.defence.tackleSuccess })), rate(op, (s) => ({ try: s.defence.tackleTry, success: s.defence.tackleSuccess })), sum(me, (s) => s.defence.tackleTry), MIN_SAMPLE),
    // 막판 실점 비율의 기준은 내가 막판에 넣은 골 비율(= 상대들이 막판에 먹은 비율)이다.
    make("headerFinish", pct(sum(me, (s) => s.shoot.goalHeading), sum(me, (s) => s.shoot.heading)), pct(sum(op, (s) => s.shoot.goalHeading), sum(op, (s) => s.shoot.heading)), sum(me, (s) => s.shoot.heading), MIN_SAMPLE),
    make("lateConceded", pct(lateAgainst.late, lateAgainst.all), pct(lateFor.late, lateFor.all), lateAgainst.all, MIN_CONCEDED),
    make("outsideConceded", pct(outGoals(op), boxGoals(op)), pct(outGoals(me), boxGoals(me)), boxGoals(op), MIN_CONCEDED),
  ].filter((m): m is Metric => m !== null);
}

export type RankerMap = Map<string, RankerStats>;
export const rankerKey = (spId: number, position: number) => `${spId}:${position}`;

/**
 * 같은 선수·같은 포지션을 랭커가 썼을 때의 경기당 평균과 비교한다.
 * 랭커 기록이 있는 선수 출전만 센다. 교체 명단(포지션 28)은 뺀다.
 */
export function rankerMetrics(list: Played[], ranker: RankerMap): { metrics: Metric[]; covered: number; appearances: number } {
  const real = list.filter((p) => p.me.endType === 0 && p.opp.endType === 0);
  const apps = real.flatMap((p) => p.me.players.filter((x) => x.position !== 28));
  const hits = apps.flatMap((x) => {
    const r = ranker.get(rankerKey(x.spId, x.position));
    return r ? [{ x, r }] : [];
  });
  const covered = hits.length;
  if (covered < MIN_RANKER_APPEARANCES) return { metrics: [], covered, appearances: apps.length };
  const myShots = sum(hits, (h) => h.x.shoot);
  const rkShots = sum(hits, (h) => h.r.shoot);
  const myDribble = sum(hits, (h) => h.x.dribbleTry);
  const metrics = [
    // 출전 1회(= 선수 1명이 1경기)당 값으로 맞춘다.
    make("rankerShots", round1((myShots / covered) * 10), round1((rkShots / covered) * 10), covered, MIN_RANKER_APPEARANCES, "랭커"),
    make("rankerOnTarget", pct(sum(hits, (h) => h.x.effectiveShoot), myShots), pct(sum(hits, (h) => h.r.effectiveShoot), rkShots), myShots, MIN_SAMPLE, "랭커"),
    make("rankerDribble", pct(sum(hits, (h) => h.x.dribbleSuccess), myDribble), pct(sum(hits, (h) => h.r.dribbleSuccess), sum(hits, (h) => h.r.dribbleTry)), myDribble, MIN_SAMPLE, "랭커"),
  ].filter((m): m is Metric => m !== null);
  return { metrics, covered, appearances: apps.length };
}

/**
 * 약점은 차이가 큰 순으로 3개, 장점은 최대 3개.
 * 기준보다 GAP 넘게 나쁜 것이 3개보다 적으면, 기준보다 조금이라도 나쁜 것으로 채우고 mild로 표시한다.
 */
export function diagnose(metrics: Metric[]) {
  const worse = metrics.filter((m) => m.gap < 0).sort((a, b) => a.gap - b.gap);
  const weak = worse.slice(0, 3).map((m) => ({ ...m, mild: m.gap > -GAP }));
  const strong = metrics.filter((m) => m.gap >= GAP).sort((a, b) => b.gap - a.gap).slice(0, 3);
  return { weak, strong };
}

const unitText = (m: Metric, v: number) => (m.unit === "%" ? `${v}%` : `${v}개`);
const baseName = (m: Metric) => (m.basis === "랭커" ? "같은 선수를 쓴 랭커" : "같은 경기 상대들");
const baseTopic = (m: Metric) => (m.basis === "랭커" ? "같은 선수를 쓴 랭커는" : "같은 경기 상대들은");

/** 약점 한 줄과 근거 문장. 단정하지 않고 숫자와 표본을 함께 쓴다. */
export function weaknessText(m: Metric & { mild?: boolean }) {
  const d = DEFS[m.key];
  return {
    headline: m.mild ? `차이는 작지만, ${d.weak}` : d.weak,
    evidence: `${d.measure} ${unitText(m, m.me)}예요. ${baseTopic(m)} ${unitText(m, m.base)}예요. (표본: ${m.sampleLabel} ${m.sample})`,
    tip: d.tip,
  };
}
export const strengthText = (m: Metric) => `${DEFS[m.key].measure} ${unitText(m, m.me)}로 ${baseName(m)}(${unitText(m, m.base)})보다 좋아요.`;

/** 경기를 묶어 승무패·승률을 센다. 경기 수가 많은 순. */
export function groupBy(list: Played[], keyOf: (p: Played) => string) {
  const m = new Map<string, Played[]>();
  for (const p of list) m.set(keyOf(p), [...(m.get(keyOf(p)) ?? []), p]);
  return [...m].map(([key, ps]) => ({ key, ...summarize(ps) })).sort((a, b) => b.total - a.total);
}

/**
 * 선발 포지션으로 포메이션을 추정한다. 수비(1~8)·수비형 미드(9~11)·미드(12~16)·공격형 미드(17~19)·공격(20~27) 인원을 0을 빼고 잇는다.
 * shortcut: 비공식 추정. match-detail에 포메이션 값이 없어 포지션 번호로만 센다. 경기 중 바꾼 전술은 마지막 배치로 잡힌다.
 */
export function formationOf(players: { position: number }[]): string | null {
  const lines = [0, 0, 0, 0, 0];
  for (const { position: p } of players) {
    if (p >= 1 && p <= 8) lines[0]++;
    else if (p <= 11 && p >= 9) lines[1]++;
    else if (p >= 12 && p <= 16) lines[2]++;
    else if (p >= 17 && p <= 19) lines[3]++;
    else if (p >= 20 && p <= 27) lines[4]++;
  }
  // 필드 선수 10명이 아니면(몰수 등으로 선수 기록이 비면) 모른다.
  return lines.reduce((a, b) => a + b, 0) === 10 ? lines.filter((x) => x > 0).join("-") : null;
}

/** 포메이션별 전적(선발 포지션으로 센 추정). 판 많은 순. 포메이션을 모르는 경기는 뺀다. */
export function formationRecord(list: Played[]): { name: string; games: number; win: number; draw: number; lose: number; winRate: number }[] {
  const m = new Map<string, { games: number; win: number; draw: number }>();
  for (const p of list) {
    const f = formationOf(p.me.players);
    if (!f) continue;
    const r = m.get(f) ?? { games: 0, win: 0, draw: 0 };
    r.games++;
    if (p.me.result === "승") r.win++;
    else if (p.me.result === "무") r.draw++;
    m.set(f, r);
  }
  return [...m].map(([name, r]) => ({ name, ...r, lose: r.games - r.win - r.draw, winRate: Math.round((r.win / r.games) * 100) })).sort((a, b) => b.games - a.games);
}

/** 응답의 controller 값 → 화면 이름. 값은 "keyboard" | "gamepad" | "etc"(record.ts에서 확인). */
export const controllerLabel = (c: string) => (c === "keyboard" ? "키보드" : c === "gamepad" ? "패드" : "그 밖(알 수 없음)");

/**
 * 승률 계산기: (w + p·n) / (g + n) ≥ t 를 만족하는 가장 작은 n.
 * w 이긴 판, g 한 판, t 목표 승률(%), p 앞으로 예상 승률(%). 비긴 판은 이기지 못한 판으로 센다.
 */
export function gamesToTarget(w: number, g: number, t: number, p: number): { err: string } | { done: true; now: number } | { n: number; wins: number; now: number } {
  if (![w, g, t, p].every(Number.isFinite) || g < 1 || w < 0 || w > g || t <= 0 || t >= 100 || p < 0 || p > 100) return { err: "숫자를 다시 확인해 주세요. 이긴 판은 한 판보다 클 수 없고, 목표 승률은 1~99% 사이여야 해요." };
  const now = (w / g) * 100;
  if (now >= t) return { done: true, now };
  if (p <= t) return { err: `앞으로 예상 승률이 목표(${t}%)보다 높아야 닿을 수 있어요. 지금은 ${now.toFixed(1)}%예요.` };
  const n = Math.ceil(((t / 100) * g - w) / (p / 100 - t / 100) - 1e-9);
  return { n, wins: Math.ceil((p / 100) * n - 1e-9), now };
}

type MetricKey = keyof typeof DEFS;
/** 지표 이름·문장·처방. 처방은 일반적인 조작 요령이며 효과를 검증한 값이 아니다(비공식). */
const DEFS = {
  finishing: { label: "슛 대비 골 비율", unit: "%", higherBetter: true, sampleLabel: "내 슛", measure: "내 슛 중 골이 된 비율은", weak: "슛이 골로 이어지는 비율이 낮은 편이에요.", tip: "박스 안, 골대 정면에서 쏘는 슛을 늘려 보세요. 각이 좁으면 슛 대신 옆으로 한 번 더 패스하세요." },
  onTarget: { label: "유효슛 비율", unit: "%", higherBetter: true, sampleLabel: "내 슛", measure: "내 슛 중 골대 안으로 간 비율은", weak: "슛이 골대 밖으로 가는 일이 많은 편이에요.", tip: "수비가 붙어 있을 때 급하게 쏘지 말고, 한 번 접어 공간을 만든 뒤 쏘세요." },
  shotsPerGame: { label: "경기당 슛", unit: "개", higherBetter: true, sampleLabel: "경기", measure: "한 경기 평균 슛은", weak: "슛까지 가는 횟수가 적은 편이에요.", tip: "박스 근처에서 공을 잡으면 패스를 한 번 줄이고 슛으로 마무리해 보세요." },
  passRate: { label: "패스 성공률", unit: "%", higherBetter: true, sampleLabel: "패스 시도", measure: "패스 성공률은", weak: "패스가 끊기는 일이 많은 편이에요.", tip: "앞이 막혔으면 옆이나 뒤로 먼저 돌리고, 가까운 선수에게 짧게 주세요." },
  throughRate: { label: "스루 패스 성공률", unit: "%", higherBetter: true, sampleLabel: "스루 패스 시도", measure: "스루 패스 성공률은", weak: "스루 패스가 끊기는 일이 많은 편이에요.", tip: "공격수가 수비수보다 먼저 뛰기 시작할 때만 스루 패스를 넣고, 아니면 짧은 패스로 바꾸세요." },
  tackleRate: { label: "태클 성공률", unit: "%", higherBetter: true, sampleLabel: "태클 시도", measure: "태클 성공률은", weak: "태클이 빗나가는 일이 많은 편이에요.", tip: "바로 달려들지 말고 거리를 두고 따라가다가, 상대가 공을 길게 칠 때 들어가세요." },
  headerFinish: { label: "헤더 골 비율", unit: "%", higherBetter: true, sampleLabel: "내 헤더", measure: "내 헤더 중 골이 된 비율은", weak: "헤더가 골로 이어지는 비율이 낮은 편이에요.", tip: "크로스는 키 큰 선수가 박스 안에 들어간 뒤에 올리고, 수비가 몰려 있으면 땅볼 패스로 바꾸세요." },
  lateConceded: { label: "75분 이후 실점 비율", unit: "%", higherBetter: false, sampleLabel: "먹은 골", measure: "먹은 골 중 75분 이후 비율은", weak: "경기 막판(75분 이후)에 먹는 골이 많은 편이에요.", tip: "70분쯤 앞서 있으면 무리한 공격을 줄이고, 뒤에서 공을 돌리며 시간을 쓰세요." },
  outsideConceded: { label: "박스 밖 실점 비율", unit: "%", higherBetter: false, sampleLabel: "먹은 골", measure: "먹은 골 중 박스 밖 슛 비율은", weak: "페널티 박스 밖에서 먹는 골이 많은 편이에요.", tip: "공을 가진 상대 앞에 가장 가까운 수비수를 세워 골대와 공 사이를 막으세요." },
  rankerShots: { label: "같은 선수 슛 (10명 출전당)", unit: "개", higherBetter: true, sampleLabel: "선수 출전", measure: "선수 10명 출전당 슛은", weak: "같은 선수를 쓴 랭커보다 슛이 적은 편이에요.", tip: "공격수가 박스 근처에서 공을 잡으면 망설이지 말고 슛까지 가 보세요." },
  rankerOnTarget: { label: "같은 선수 유효슛 비율", unit: "%", higherBetter: true, sampleLabel: "내 선수 슛", measure: "내 선수들 슛 중 유효슛 비율은", weak: "같은 선수를 쓴 랭커보다 유효슛 비율이 낮은 편이에요.", tip: "먼 거리에서 쏘는 슛을 줄이고, 수비수와 거리가 생겼을 때 쏘세요." },
  rankerDribble: { label: "같은 선수 드리블 성공률", unit: "%", higherBetter: true, sampleLabel: "드리블 시도", measure: "드리블 성공률은", weak: "같은 선수를 쓴 랭커보다 드리블 성공률이 낮은 편이에요.", tip: "수비수와 붙었을 때는 드리블보다 패스를 먼저 생각하고, 빈 공간이 있을 때만 치고 나가세요." },
} as const satisfies Record<string, { label: string; unit: "%" | "개"; higherBetter: boolean; sampleLabel: string; measure: string; weak: string; tip: string }>;
