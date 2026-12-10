import { OVR_WEIGHTS, type OvrPosition, type StatName } from "./weights";

export * from "./weights";

export type Stats = Partial<Record<StatName, number>>;

/**
 * 포지션 OVR = floor(Σ 능력치×가중치 ÷ 가중치 합). docs/research.md 3.4, training-tactics.md 1장.
 * 입력 능력치는 강화·적응도·팀컬러가 이미 반영된 최종값이어야 한다.
 * 가중치에 필요한 능력치가 하나라도 빠지면 null (지어낸 값으로 채우지 않는다).
 */
export function calcOvr(stats: Stats, position: OvrPosition): number | null {
  let sum = 0;
  let total = 0;
  for (const [name, w] of Object.entries(OVR_WEIGHTS[position]) as [StatName, number][]) {
    const v = stats[name];
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
    sum += v * w;
    total += w;
  }
  return Math.floor(sum / total + 1e-9);
}
