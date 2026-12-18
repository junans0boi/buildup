import type { RankResult } from "./rank";

/** 지금 등급 엠블럼에 쓸 값. 랭커는 공식경기 등급, 1만 위 밖은 프로필 등급(감독모드면 52). 모르면 null. */
export function nowDivision(r: RankResult | null): { division: number; matchType: number } | null {
  if (!r?.ok) return null;
  if (r.ranked) return r.data.division === null ? null : { division: r.data.division, matchType: 50 };
  return r.profile ? { division: r.profile.division, matchType: r.profile.manager ? 52 : 50 } : null;
}
