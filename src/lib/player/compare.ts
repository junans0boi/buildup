import { OVR_WEIGHTS, type OvrPosition, type StatName } from "../ovr";
import { enhanceBonus, isPosition, MAX_LV, type Position } from "./ability";

/** 선수 비교(PLAN 10단계). URL 하나에 카드별 강화·적응도·포지션·팀컬러를 담는다. */
export const MAX_COMPARE = 3;
export const MAX_ADAPT = 5;
export const MAX_TEAM_COLOR = 10;

export interface CompareSlot { spid: number; lv: number; adapt: number; pos: Position | null; tc: number }

/** 적응도 n단계 = 1단계 대비 +(n−1). 최대 +4(PLAN 17단계: 공식 안내 기준, 게임에서 확인 중). */
export const adaptBonus = (adapt: number) => Math.min(Math.max(adapt, 1), MAX_ADAPT) - 1;

/**
 * 1강 능력치에 더할 값 = 강화 + 적응도 + 팀컬러.
 * shortcut: 팀컬러는 사용자가 넣은 "전체 +N"만 더한다(세부 능력치 보너스·발동 판정 없음), 17단계 실제 능력치 계산이 병합되면 그 함수로 바꾼다.
 */
export const totalBonus = (s: Pick<CompareSlot, "lv" | "adapt" | "tc">) => enhanceBonus(s.lv) + adaptBonus(s.adapt) + s.tc;

/** 모든 능력치에 같은 값을 더하므로 포지션 OVR도 같은 값만큼 오른다(가중 평균 + b = 가중 평균에 b). */
export const statAt = (base: number, s: Pick<CompareSlot, "lv" | "adapt" | "tc">) => base + totalBonus(s);

/** 한 줄 값들 → 가장 높은 값과 첫 카드 대비 차이. 값이 없는 카드(null)는 비교에서 빠진다. */
export function rowOf(values: (number | null)[]): { best: number | null; diff: (number | null)[] } {
  const nums = values.filter((v): v is number => v !== null);
  const best = nums.length > 1 && new Set(nums).size > 1 ? Math.max(...nums) : null; // 한 장뿐이거나 모두 같으면 강조하지 않는다
  const first = values[0];
  return { best, diff: values.map((v, i) => (i === 0 || v === null || first === null ? null : v - first)) };
}

/** 포지션 OVR 가중치가 큰 능력치부터. 같은 가중치·가중치 없는 능력치는 받은 순서 그대로(안정 정렬). */
export function byWeight(stats: readonly StatName[], pos: Position | null): { stat: StatName; weight: number }[] {
  const w = pos && pos in OVR_WEIGHTS ? OVR_WEIGHTS[pos as OvrPosition] : {};
  return stats.map((stat) => ({ stat, weight: w[stat] ?? 0 })).sort((a, b) => b.weight - a.weight);
}

const list = (v: unknown): string[] => (Array.isArray(v) ? v[0] : v)?.toString().split(",") ?? [];
const int = (v: string | undefined, lo: number, hi: number, dflt: number) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isInteger(n) && n >= lo && n <= hi ? n : dflt;
};

/** ?ids=spid,spid&g=강화&a=적응도&p=포지션&t=팀컬러 → 카드 칸. 잘못된 값은 기본값(1강·적응도 1·대표 포지션·팀컬러 0), 중복 spid는 버린다. */
export function parseCompare(q: Record<string, unknown>): CompareSlot[] {
  const [g, a, p, t] = ["g", "a", "p", "t"].map((k) => list(q[k]));
  const seen = new Set<number>();
  const out: CompareSlot[] = [];
  list(q.ids).forEach((raw, i) => {
    const spid = Number(raw);
    if (!Number.isInteger(spid) || spid <= 0 || seen.has(spid) || out.length >= MAX_COMPARE) return;
    seen.add(spid);
    out.push({ spid, lv: int(g[i], 1, MAX_LV, 1), adapt: int(a[i], 1, MAX_ADAPT, 1), pos: isPosition(p[i]) ? p[i] : null, tc: int(t[i], 0, MAX_TEAM_COLOR, 0) });
  });
  return out;
}

/** parseCompare의 반대. 기본값뿐인 칸은 생략해 URL을 짧게. */
export function compareHref(slots: CompareSlot[]): string {
  if (slots.length === 0) return "/player/compare";
  const q = [`ids=${slots.map((s) => s.spid).join(",")}`];
  const add = (k: string, vals: (string | number)[], dflt: string) => {
    if (vals.some((v) => String(v) !== dflt)) q.push(`${k}=${vals.join(",")}`);
  };
  add("g", slots.map((s) => s.lv), "1");
  add("a", slots.map((s) => s.adapt), "1");
  add("p", slots.map((s) => s.pos ?? ""), "");
  add("t", slots.map((s) => s.tc), "0");
  return `/player/compare?${q.join("&")}`;
}
