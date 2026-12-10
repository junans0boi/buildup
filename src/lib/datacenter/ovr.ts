import { calcOvr, OVR_WEIGHTS, STAT_NAMES, type OvrPosition, type Stats } from "../ovr";

/**
 * datacenter_player.stats(jsonb, 1강 기준 한글 능력치)로 포지션별 OVR을 계산한다.
 * 모르는 키나 숫자가 아닌 값이 있으면 throw(저장 형식이 어긋난 것). 빠진 능력치가 있는 포지션은 결과에서 뺀다.
 */
export function ovrByPosition(stored: Record<string, unknown>): Partial<Record<OvrPosition, number>> {
  const stats: Stats = {};
  for (const [k, v] of Object.entries(stored)) {
    if (!(STAT_NAMES as readonly string[]).includes(k)) throw new Error(`알 수 없는 능력치 '${k}'`);
    if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`'${k}' 값이 숫자가 아닙니다.`);
    stats[k as keyof Stats] = v;
  }
  const out: Partial<Record<OvrPosition, number>> = {};
  for (const p of Object.keys(OVR_WEIGHTS) as OvrPosition[]) {
    const v = calcOvr(stats, p);
    if (v !== null) out[p] = v;
  }
  return out;
}
