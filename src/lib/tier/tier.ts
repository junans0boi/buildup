import { enhanceBonus } from "../player/ability";

/** 포지션 묶음. 번호는 Open API spposition 메타(0 GK ~ 27 LW, 28 SUB). */
export const GROUPS = {
  fw: { label: "공격수", positions: [20, 21, 22, 23, 24, 25, 26, 27] },
  mf: { label: "미드필더", positions: [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] },
  df: { label: "수비수", positions: [1, 2, 3, 4, 5, 6, 7, 8] },
  gk: { label: "골키퍼", positions: [0] },
} as const;
export type GroupKey = keyof typeof GROUPS;
export const isGroupKey = (v: unknown): v is GroupKey => typeof v === "string" && v in GROUPS;
/** 주소의 팀컬러 id(?tc=). 양의 정수가 아니면 null. */
export const teamColorId = (v: unknown): number | null => {
  const n = typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : 0;
  return n > 0 ? n : null;
};
export const groupOf = (position: number): GroupKey | null =>
  (Object.keys(GROUPS) as GroupKey[]).find((k) => (GROUPS[k].positions as readonly number[]).includes(position)) ?? null;

type Stats = { goal: number; assist: number; tackle: number; block: number };
/**
 * 비공식 기준. 넥슨이 정한 티어가 아니라 빌드업이 임의로 고른 점수다(모두 한 경기 평균의 합).
 * shortcut: Open API ranker-stats에는 사용률(랭커 몇 %가 쓰는지)이 없고 경기당 평균 기록만 있어 그 기록으로 줄을 세운다.
 * 랭커 경기 집계가 가능해지면 사용률 기준(목업의 25명·15명)으로 바꾼다.
 * 골키퍼는 선방 기록이 응답에 없어 점수를 매기지 않는다(null).
 */
export const SCORE: Record<GroupKey, { label: string; of: (s: Stats) => number } | null> = {
  fw: { label: "골 + 도움", of: (s) => s.goal + s.assist },
  mf: { label: "골 + 도움 + 태클 + 차단", of: (s) => s.goal + s.assist + s.tackle + s.block },
  df: { label: "태클 + 차단", of: (s) => s.tackle + s.block },
  gk: null,
};

export type Tier = "S" | "A" | "B";
/** 비공식 기준. 점수 순위가 위에서 10% 안이면 S, 40% 안이면 A, 그 아래 B. */
export const TIER_TOP = { S: 0.1, A: 0.4 } as const;
/** ranker-stats는 최근 20경기 평균이다. 20경기를 못 채운 줄은 표본이 적어 티어를 매기지 않는다. */
export const FULL_SAMPLE = 20;

export const tierOfRank = (index: number, total: number): Tier => {
  const top = (index + 1) / total;
  return top <= TIER_TOP.S ? "S" : top <= TIER_TOP.A ? "A" : "B";
};

export interface Ranked { score: number | null; tier: Tier | null; few: boolean }
/** 점수가 높은 순으로 세우고 티어를 붙인다. 표본이 적은 줄은 티어 없이 뒤로 보낸다. 점수 기준이 없으면(골키퍼) 티어 없이 그대로 둔다. */
export function rankRows<T extends { matchCount: number; stats: Stats }>(rows: T[], group: GroupKey): (T & Ranked)[] {
  const score = SCORE[group];
  const all = rows.map((r) => ({ ...r, score: score ? score.of(r.stats) : null, few: r.matchCount < FULL_SAMPLE }));
  const full = all.filter((r) => !r.few).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const few = all.filter((r) => r.few).sort((a, b) => b.matchCount - a.matchCount);
  return [...full.map((r, i) => ({ ...r, tier: score ? tierOfRank(i, full.length) : null })), ...few.map((r) => ({ ...r, tier: null }))];
}

/** 0으로 나누면 null. 화면에서 "–"로 보여 준다. */
export const rate = (success: number, tries: number) => (tries > 0 ? Math.round((success / tries) * 100) : null);

/** 랭커 통계의 넥슨 포지션(RS·LCB·RDM…) → 데이터센터 position_ovr 키(ST·CB·CDM…). */
const OVR_KEY: Record<string, string> = { LS: "ST", RS: "ST", LCB: "CB", RCB: "CB", LDM: "CDM", RDM: "CDM", LCM: "CM", RCM: "CM", LAM: "CAM", RAM: "CAM" };
export const ovrKey = (positionName: string) => OVR_KEY[positionName] ?? positionName;
/** 그 자리 lv강 OVR(데이터센터 1강 값 + 강화 보정). 데이터센터에 없으면 null. */
export const ovrAt = (positionOvr: Record<string, number> | null, positionName: string, lv = 1) => {
  const base = positionOvr?.[ovrKey(positionName)];
  return base === undefined ? null : base + enhanceBonus(lv);
};

/** 카드 OVR을 볼 강화. 1강은 실제로 쓰는 사람이 없어 뺐다. */
export const LEVELS = [5, 8, 10] as const;
export const DEFAULT_LV = 8;
/** 주소의 ?lv=. LEVELS 밖이면 기본값. */
export const lvOf = (v: unknown): number => (LEVELS as readonly number[]).find((n) => String(n) === v) ?? DEFAULT_LV;
