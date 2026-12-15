/**
 * 넥슨 등급(division.json) → 공식 등급 이미지.
 * 넥슨 데이터센터 랭킹(fconline.nexon.com/datacenter/rank)이 쓰는 규칙: ico_rank{n}.png, n은 슈퍼 챔피언스 0 ~ 유망주3 20.
 * 감독모드는 같은 번호에 _m(‘MANAGER’ 엠블럼). 0~20 모두 HTTP 200, 21은 404(2026-12-15 확인).
 */
export const DIVISIONS = [
  [800, "슈퍼 챔피언스"], [900, "챔피언스"], [1000, "슈퍼 챌린지"],
  [1100, "챌린저1"], [1200, "챌린저2"], [1300, "챌린저3"],
  [1700, "마스터1"], [1800, "마스터2"], [1900, "마스터3"],
  [2000, "월드클래스1"], [2100, "월드클래스2"], [2200, "월드클래스3"],
  [2300, "프로1"], [2400, "프로2"], [2500, "프로3"],
  [2600, "세미프로1"], [2700, "세미프로2"], [2800, "세미프로3"],
  [2900, "유망주1"], [3000, "유망주2"], [3100, "유망주3"],
] as const;

const BASE = "https://ssl.nexon.com/s2/game/fo4/obt/rank/large/update_2026/ico_rank";

export const divisionName = (id: number) => DIVISIONS.find(([d]) => d === id)?.[1] ?? `등급 ${id}`;

/** matchType 52(감독모드)는 감독모드 엠블럼. 모르는 번호면 null. */
export function divisionIcon(id: number, matchType: number): string | null {
  const n = DIVISIONS.findIndex(([d]) => d === id);
  return n < 0 ? null : `${BASE}${n}${matchType === 52 ? "_m" : ""}.png`;
}
