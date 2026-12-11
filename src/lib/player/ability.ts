import { CUM_OVR } from "../enhance/data";
import type { StatName } from "../ovr";

/** 세부 능력치 34종 묶음. 순서는 넥슨 데이터센터·FIFA 표기와 같다. */
export const STAT_GROUPS: readonly { label: string; stats: readonly StatName[] }[] = [
  { label: "스피드", stats: ["속력", "가속력"] },
  { label: "슛", stats: ["골 결정력", "슛 파워", "중거리 슛", "위치 선정", "발리 슛", "페널티 킥"] },
  { label: "패스", stats: ["짧은 패스", "시야", "크로스", "긴 패스", "프리킥", "커브"] },
  { label: "드리블", stats: ["드리블", "볼 컨트롤", "민첩성", "밸런스", "반응 속도", "침착성"] },
  { label: "수비", stats: ["대인 수비", "태클", "가로채기", "헤더", "슬라이딩 태클"] },
  { label: "피지컬", stats: ["몸싸움", "스태미너", "적극성", "점프"] },
  { label: "GK", stats: ["GK 다이빙", "GK 핸들링", "GK 킥", "GK 반응속도", "GK 위치 선정"] },
];

/** 능력치 색 구간(globals.css .s1~.s5 글자색). 위에서부터 처음 맞는 구간. */
export const STAT_TONES = [
  { min: 120, cls: "s5", label: "120 이상" },
  { min: 110, cls: "s4", label: "110~119" },
  { min: 100, cls: "s3", label: "100~109" },
  { min: 80, cls: "s2", label: "80~99" },
  { min: -Infinity, cls: "s1", label: "80 미만" },
] as const;
export const statTone = (v: number) => STAT_TONES.find((t) => v >= t.min)!;

/** 데이터센터 position_ovr 키. 화면 표시·필터 순서(공격 → 수비 → GK). */
export const POSITIONS = ["ST", "CF", "LF", "RF", "LW", "RW", "CAM", "LM", "RM", "CM", "CDM", "LWB", "RWB", "LB", "RB", "CB", "SW", "GK"] as const;
export type Position = (typeof POSITIONS)[number];
export const isPosition = (v: unknown): v is Position => (POSITIONS as readonly unknown[]).includes(v);

const POS_KIND: Record<string, string> = { GK: "gk", CB: "df", SW: "df", LB: "df", RB: "df", LWB: "df", RWB: "df", CDM: "mf", CM: "mf", LM: "mf", RM: "mf", CAM: "mf" };
/** globals.css .pos 색 이름(fw·mf·df·gk). */
export const posKind = (p: string) => POS_KIND[p] ?? "fw";

export const MAX_LV = 13;
/** 1강 대비 n강 보정. 강화는 모든 능력치에 같은 값을 더하므로 OVR도 같은 값만큼 오른다(docs/research.md 6-3, competitors/training-tactics.md). */
export const enhanceBonus = (lv: number) => (lv <= 1 ? 0 : CUM_OVR[lv]);

/** 넥슨 1강 포지션 OVR → n강 OVR, 높은 순. 같은 값이면 POSITIONS 순서. 모르는 포지션 키는 버린다. */
export function positionOvrAt(base: Record<string, number>, lv: number): { position: Position; ovr: number }[] {
  const b = enhanceBonus(lv);
  return POSITIONS.filter((p) => typeof base[p] === "number").map((p) => ({ position: p, ovr: base[p] + b })).sort((x, y) => y.ovr - x.ovr);
}

/** 대표 포지션의 1~13강 OVR 표. 1강 OVR이 없으면 빈 배열. */
export const ovrByLevel = (base1: number | undefined) =>
  base1 === undefined ? [] : Array.from({ length: MAX_LV }, (_, i) => ({ lv: i + 1, ovr: base1 + enhanceBonus(i + 1) }));

export const parseLv = (v: unknown) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n >= 1 && n <= MAX_LV ? n : 1;
};

/** 강화 배지 색(globals.css .gb.g0~g4). 1 회색, 2~4 동, 5~7 은, 8~10 금, 11+ 무지개 백금. */
export const gbClass = (lv: number) => (lv >= 11 ? "g4" : lv >= 8 ? "g3" : lv >= 5 ? "g2" : lv >= 2 ? "g1" : "g0");
export const gradeClass = (lv: number) => (lv <= 1 ? "" : lv <= 4 ? "bronze" : lv <= 7 ? "silver" : lv <= 10 ? "gold" : "plat");
