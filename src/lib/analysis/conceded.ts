import type { Shot } from "../nexon/record";
import { goalMinute, SHOT, shotTypeLabel, type Played } from "../record/stats";
import { MIN_CONCEDED } from "./diagnose";

/** 골 에어리어 폭(18.32m / 68m)의 절반. 이 안쪽 y를 "정면"으로 본다. */
const FRONT = 18.32 / 68 / 2;

export const timeBucket = (minute: number) => (minute >= 90 ? "연장" : `${Math.floor(minute / 15) * 15}~${Math.floor(minute / 15) * 15 + 15}분`);
export const zoneOf = (s: Shot) => (!s.inPenalty ? "박스 밖" : Math.abs(s.y - 0.5) <= FRONT ? "박스 안 정면" : "박스 안 측면");

export type Dimension = "시간대" | "유형" | "위치";
export interface Group {
  dim: Dimension;
  key: string;
  count: number;
  /** 먹은 골 중 비율(%) */
  share: number;
}

const groups = (dim: Dimension, keys: string[]): Group[] => {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m].map(([key, count]) => ({ dim, key, count, share: Math.round((count / keys.length) * 100) })).sort((a, b) => b.count - a.count);
};

/**
 * 먹은 골(상대 shootDetail에서 골이 된 슛)을 시간대(15분)·유형·위치로 묶는다. 몰수 경기는 뺀다.
 * top은 각 묶음에서 가장 많은 것 하나씩, 많은 순. 먹은 골이 MIN_CONCEDED보다 적으면 top은 비운다.
 */
export function concededPatterns(list: Played[]) {
  const goals = list.filter((p) => p.me.endType === 0 && p.opp.endType === 0).flatMap((p) => p.opp.shots.filter((s) => s.result === SHOT.goal));
  const byTime = groups("시간대", goals.map((s) => timeBucket(goalMinute(s.time))));
  const byType = groups("유형", goals.map((s) => shotTypeLabel(s.type)));
  const byZone = groups("위치", goals.map(zoneOf));
  const top = goals.length < MIN_CONCEDED ? [] : [byTime[0], byType[0], byZone[0]].sort((a, b) => b.count - a.count);
  return { total: goals.length, byTime, byType, byZone, top };
}

/** 묶음별 막는 요령. 일반적인 조작 요령이며 효과를 검증하지 않았다(비공식). */
export function concededTip(g: Group): string {
  if (g.dim === "시간대") {
    if (g.key === "0~15분") return "경기 시작 직후에는 라인을 내리고, 상대 공격 패턴을 먼저 보세요.";
    if (g.key === "30~45분" || g.key === "75~90분" || g.key === "연장") return "전반·후반 끝 무렵에는 무리한 공격을 줄이고, 공을 뒤에서 돌려 시간을 쓰세요.";
    return "골을 넣은 직후나 교체 직후에 집중이 풀리기 쉬워요. 바로 다음 상대 공격은 수비수 위치부터 확인하세요.";
  }
  if (g.dim === "유형") {
    if (g.key === "헤더") return "크로스를 올리는 선수에게 붙고, 박스 안에서는 키 큰 수비수로 상대 공격수를 따라가세요.";
    if (g.key === "감아차기" || g.key === "무회전 슛" || g.key === "파워 샷") return "박스 바로 밖에서 공을 잡은 상대에게 거리를 주지 말고 앞을 막으세요.";
    if (g.key === "페널티킥") return "박스 안에서 뒤나 옆에서 들어가는 태클을 줄이세요.";
    if (g.key === "프리킥") return "골대 근처에서는 태클 대신 따라가며 막아 반칙을 줄이세요.";
    return "슛 직전 패스를 끊는 게 먼저예요. 골대와 공 사이에 수비수를 세우세요.";
  }
  if (g.key === "박스 밖") return "공을 가진 상대 앞에 가장 가까운 수비수를 세워 골대와 공 사이를 막으세요.";
  if (g.key === "박스 안 정면") return "중앙 수비수 둘이 벌어지지 않게 하고, 수비형 미드필더를 박스 앞에 두세요.";
  return "측면 수비수가 너무 올라가지 않게 하고, 측면에서 들어오는 패스 길을 막으세요.";
}
