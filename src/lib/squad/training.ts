import { calcOvr, OVR_WEIGHTS, type OvrPosition, type StatName, type Stats } from "../ovr";
import { enhanceBonus } from "../player/ability";

/** 집중훈련 칸 수. 10강 이하 5칸, 11강 이상 6칸(docs/research.md 6-5, FCGG 확인). */
export const trainingSlots = (lv: number) => (lv >= 11 ? 6 : 5);
/** 칸당 최대 증가. 칸마다 +1 또는 +2. */
export const MAX_ADD = 2;

export interface TrainingPlan {
  /** 올릴 능력치. 가중치 높은 순. */
  picks: { stat: StatName; add: number; weight: number }[];
  /** 그 강화에서 훈련 전·후 OVR(우리 공식). */
  before: number;
  after: number;
  /** 훈련으로 오른 가중 점수(가중치 합 100 기준, 100점 = OVR 1). */
  gain: number;
  /** 훈련 전 다음 OVR까지 남은 가중 점수. */
  toNext: number;
  /** 가중치가 있는 능력치에서 칸 수만큼 골라 +2씩 넣는 모든 조합 수와, 그중 최대 OVR에 닿는 조합 수. */
  combos: number;
  bestCombos: number;
}

const combinations = <T,>(xs: T[], k: number): T[][] =>
  k === 0 ? [[]] : xs.flatMap((x, i) => combinations(xs.slice(i + 1), k - 1).map((c) => [x, ...c]));

/**
 * OVR을 가장 많이 올리는 집중훈련 배분. stats는 1강·팀컬러 없음 기준(datacenter_player.stats).
 * 강화는 모든 능력치에 같은 값을 더하므로 그만큼 더한 뒤 계산한다.
 * 가중치 높은 능력치부터 칸 수만큼 +2씩 넣으면 가중 점수 합이 최대다. 가중치가 같으면 OVR_WEIGHTS 순서.
 * 능력치가 빠져 OVR을 계산할 수 없으면 null.
 */
export function bestTraining(stats: Stats, position: OvrPosition, lv: number): TrainingPlan | null {
  const bonus = enhanceBonus(lv);
  const at = Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, (v ?? 0) + bonus])) as Stats;
  const before = calcOvr(at, position);
  if (before === null) return null;
  const weights = (Object.entries(OVR_WEIGHTS[position]) as [StatName, number][]).sort((a, b) => b[1] - a[1]);
  const n = trainingSlots(lv);
  const ovrWith = (names: StatName[]) => calcOvr({ ...at, ...Object.fromEntries(names.map((s) => [s, at[s]! + MAX_ADD])) }, position)!;
  const picks = weights.slice(0, n).map(([stat, weight]) => ({ stat, add: MAX_ADD, weight }));
  const after = ovrWith(picks.map((p) => p.stat));
  const sum = weights.reduce((s, [k, w]) => s + at[k]! * w, 0);
  const all = combinations(weights.map(([k]) => k), Math.min(n, weights.length));
  return {
    picks,
    before,
    after,
    gain: picks.reduce((s, p) => s + p.add * p.weight, 0),
    toNext: 100 - (sum % 100),
    combos: all.length,
    bestCombos: all.filter((c) => ovrWith(c) === after).length,
  };
}

/** 근거 문장. 화면에 그대로 쓴다. */
export function trainingReason(plan: TrainingPlan, position: string): string[] {
  const [top] = plan.picks;
  const lines = [
    `${position}에서는 ${top.stat}의 OVR 가중치(${top.weight})가 가장 커요. 가중치가 큰 ${plan.picks.length}개를 +2씩 올리면 가중 점수가 ${plan.gain}점 올라요(100점 = OVR 1).`,
    `지금은 다음 OVR까지 ${plan.toNext}점이 남아 있어서, 이 배분으로 OVR이 ${plan.after - plan.before} 올라요.`,
  ];
  if (plan.bestCombos > 1)
    lines.push(`가중치 있는 능력치로 만들 수 있는 ${plan.combos}개 조합 중 ${plan.bestCombos}개가 같은 OVR이에요. 그 안에서는 경기에서 체감되는 능력치를 골라도 돼요.`);
  return lines;
}
