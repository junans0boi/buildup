import type { Category, Level, Type } from "../datacenter/team-color";
import { calcOvr, type OvrPosition, type StatName, type Stats } from "../ovr";
import { enhanceBonus } from "../player/ability";

/**
 * 실제 능력치(PLAN 17단계 2): 1강 세부 능력치 + 강화 + 적응도 + 팀컬러(전체 + 세부) → 포지션 가중치로 OVR.
 * 데이터센터 PlayerAbility 응답과 대조했다(real.test.ts). 데이터센터 계산기는 소속·관계·강화 팀컬러를 모두 더한다.
 */

/** team_color 표 한 줄. */
export interface ColorRow { id: number; name: string; category: Category | null; type: Type | null; minGrade: number | null; levels: Level[] }
/** 켜진 팀컬러 단계 하나의 효과. */
export interface Effect { id: number; name: string; level: number; ovr: number; stats: Level["stats"] }

export const MAX_ADAPT = 5;
/** 이미 쓰고 있는 선수의 적응도 기본값. 오래 쓴 선수는 보통 5단계다(새로 산 카드는 1). 화면에서 바꿀 수 있다. */
export const OWN_ADAPT = 5;
/** 적응도 n단계 = 1단계 대비 +(n−1), 최대 +4. 데이터센터 n1Grow 4(적응도 5)에서 전체 +4로 확인. */
export const adaptBonus = (adapt: number) => Math.min(Math.max(adapt, 1), MAX_ADAPT) - 1;

/** count명일 때 켜지는 가장 높은 단계. 첫 단계 인원보다 적으면 null. */
export function effectAt(row: Pick<ColorRow, "id" | "name" | "levels">, count: number): Effect | null {
  const i = row.levels.findLastIndex((l) => count >= l.need);
  return i < 0 ? null : { id: row.id, name: row.name, level: i + 1, ovr: row.levels[i].ovr, stats: row.levels[i].stats };
}

export interface Setting { lv: number; adapt: number; effects: Effect[]; /** 집중훈련 등 능력치별로 더할 값 */ extra?: Stats }

/** 모든 능력치에 같은 값을 더하는 부분(강화 + 적응도 + 팀컬러 전체). */
export const flatBonus = (s: Setting) => enhanceBonus(s.lv) + adaptBonus(s.adapt) + s.effects.reduce((a, e) => a + e.ovr, 0);

export function realStats(base: Stats, s: Setting): Stats {
  const flat = flatBonus(s);
  const out: Stats = {};
  for (const [k, v] of Object.entries(base) as [StatName, number][]) {
    out[k] = v + flat + s.effects.reduce((a, e) => a + (e.stats[k] ?? 0), 0) + (s.extra?.[k] ?? 0);
  }
  return out;
}

/** 실제 포지션 OVR. 세부 능력치가 모자라면 null. */
export const realOvr = (base: Stats, pos: OvrPosition, s: Setting) => calcOvr(realStats(base, s), pos);

/** 팀컬러 효과가 그 자리 OVR을 얼마나 올리나(세부 보너스는 가중치에 따라 다르다). 계산할 수 없으면 0. */
export function colorDelta(base: Stats, pos: OvrPosition, lv: number, effects: Effect[], adapt = 1): number {
  if (!effects.length) return 0;
  const a = realOvr(base, pos, { lv, adapt, effects });
  const b = realOvr(base, pos, { lv, adapt, effects: [] });
  return a === null || b === null ? 0 : a - b;
}

const signed = (n: number) => `+${n}`;
/** 툴팁용 내역. 예: "1강 126 + 강화 +17 + 적응도 +4 + 바이에른 뮌헨 3단계 +3(짧은 패스 +2·슛 파워 +1)". */
export function breakdown(base1: number | null, s: Setting): string {
  const parts = [base1 === null ? "1강" : `1강 ${base1}`];
  if (enhanceBonus(s.lv)) parts.push(`강화 ${signed(enhanceBonus(s.lv))}`);
  if (adaptBonus(s.adapt)) parts.push(`적응도 ${signed(adaptBonus(s.adapt))}`);
  for (const e of s.effects) {
    const st = Object.entries(e.stats).map(([k, v]) => `${k} ${signed(v)}`).join("·");
    parts.push(`${e.name} ${e.level}단계${e.ovr ? ` ${signed(e.ovr)}` : ""}${st ? `(${st})` : ""}`);
  }
  return parts.join(" + ");
}

/** 능력치 하나의 내역. 예: "1강 120 + 강화 +17 + 적응도 +4 + 바이에른 뮌헨 3단계 +5(전체 +3·짧은 패스 +2)". */
export function statBreakdown(base1: number, stat: StatName, s: Setting): string {
  const parts = [`1강 ${base1}`];
  if (enhanceBonus(s.lv)) parts.push(`강화 ${signed(enhanceBonus(s.lv))}`);
  if (adaptBonus(s.adapt)) parts.push(`적응도 ${signed(adaptBonus(s.adapt))}`);
  for (const e of s.effects) {
    const st = e.stats[stat] ?? 0;
    if (e.ovr || st) parts.push(`${e.name} ${e.level}단계 ${signed(e.ovr + st)}${e.ovr && st ? `(전체 ${signed(e.ovr)}·${stat} ${signed(st)})` : ""}`);
  }
  return parts.join(" + ");
}

/**
 * 교체 후보가 target(지금 선수의 실제 OVR) 이상이 되는 가장 낮은 강화. 13강으로도 못 미치면 null.
 * setting(lv): 그 강화일 때의 설정(새 카드는 적응도 1, 강화 팀컬러 조건은 강화에 따라 달라진다).
 */
export function minGradeFor(base: Stats, pos: OvrPosition, target: number, setting: (lv: number) => Setting): { lv: number; ovr: number } | null {
  for (let lv = 1; lv <= 13; lv++) {
    const ovr = realOvr(base, pos, setting(lv));
    if (ovr === null) return null;
    if (ovr >= target) return { lv, ovr };
  }
  return null;
}
