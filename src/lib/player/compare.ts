import { OVR_WEIGHTS, type OvrPosition, type StatName } from "../ovr";
import { MAX_ADAPT, realOvr, realStats, flatBonus, type ColorRow, type Effect, type Setting } from "../teamcolor/real";
import { isPosition, MAX_LV, type Position } from "./ability";

export { adaptBonus, MAX_ADAPT } from "../teamcolor/real";

/** 선수 비교(PLAN 10단계). URL 하나에 카드별 강화·적응도·포지션·팀컬러를 담는다. */
export const MAX_COMPARE = 3;

/** 고른 팀컬러 하나: [팀컬러 id, 단계]. [0, 0]이면 없음. */
export type ColorPick = [number, number];
export const NONE: ColorPick = [0, 0];
/** 카드에 켤 팀컬러: 소속·특성(관계)·강화. 비교 화면에는 선발이 없어 인원 대신 단계를 직접 고른다. */
export interface SlotColors { aff: ColorPick; feat: ColorPick; enh: ColorPick }
export const noColors = (): SlotColors => ({ aff: NONE, feat: NONE, enh: NONE });

export interface CompareSlot { spid: number; lv: number; adapt: number; pos: Position | null; tc: SlotColors }

const effectOf = (rows: Map<number, ColorRow>, [id, level]: ColorPick): Effect | null => {
  const r = rows.get(id);
  const l = r?.levels[level - 1];
  return r && l ? { id, name: r.name, level, ovr: l.ovr, stats: l.stats } : null;
};

/** 칸의 강화·적응도·팀컬러 → 실제 능력치 설정(src/lib/teamcolor/real.ts). 강화 팀컬러는 카드 강화가 조건 이상일 때만. */
export function settingOf(s: Pick<CompareSlot, "lv" | "adapt" | "tc">, rows: Map<number, ColorRow>): Setting {
  const enhOk = (rows.get(s.tc.enh[0])?.minGrade ?? Infinity) <= s.lv;
  const effects = [effectOf(rows, s.tc.aff), effectOf(rows, s.tc.feat), enhOk ? effectOf(rows, s.tc.enh) : null].filter((e): e is Effect => e !== null);
  return { lv: s.lv, adapt: s.adapt, effects };
}

/** 고른 포지션 OVR. 가중치 표가 없는 SW는 넥슨 1강 값에 전체 보너스만 더한다. */
export function slotOvr(stats: Record<StatName, number>, positionOvr: Record<string, number>, pos: Position | null, set: Setting): number | null {
  if (!pos) return null;
  if (pos in OVR_WEIGHTS) return realOvr(stats, pos as OvrPosition, set);
  return positionOvr[pos] === undefined ? null : positionOvr[pos] + flatBonus(set);
}
export const slotStat = (stats: Record<StatName, number>, n: StatName, set: Setting) => realStats({ [n]: stats[n] }, set)[n] ?? null;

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

const pickOf = (v: string | undefined): ColorPick => {
  const [id, lv] = (v ?? "").split(".").map(Number);
  return Number.isInteger(id) && id > 0 && Number.isInteger(lv) && lv >= 1 && lv <= 4 ? [id, lv] : NONE;
};
/** "소속.단계_특성.단계_강화.단계"(예 1023.3_0.0_10001.2). 옛 주소의 숫자 하나(전체 +N)는 없음으로 본다. */
export const colorsOf = (v: string | undefined): SlotColors => {
  const [aff, feat, enh] = (v ?? "").split("_");
  return v?.includes("_") ? { aff: pickOf(aff), feat: pickOf(feat), enh: pickOf(enh) } : noColors();
};
export const colorsParam = (c: SlotColors) => [c.aff, c.feat, c.enh].map((p) => p.join(".")).join("_");

/** ?ids=spid,spid&g=강화&a=적응도&p=포지션&t=팀컬러 → 카드 칸. 잘못된 값은 기본값(1강·적응도 1·대표 포지션·팀컬러 없음), 중복 spid는 버린다. */
export function parseCompare(q: Record<string, unknown>): CompareSlot[] {
  const [g, a, p, t] = ["g", "a", "p", "t"].map((k) => list(q[k]));
  const seen = new Set<number>();
  const out: CompareSlot[] = [];
  list(q.ids).forEach((raw, i) => {
    const spid = Number(raw);
    if (!Number.isInteger(spid) || spid <= 0 || seen.has(spid) || out.length >= MAX_COMPARE) return;
    seen.add(spid);
    out.push({ spid, lv: int(g[i], 1, MAX_LV, 1), adapt: int(a[i], 1, MAX_ADAPT, 1), pos: isPosition(p[i]) ? p[i] : null, tc: colorsOf(t[i]) });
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
  add("t", slots.map((s) => colorsParam(s.tc)), colorsParam(noColors()));
  return `/player/compare?${q.join("&")}`;
}

/** 선수 상세 주소. 기본값(1강·적응도 1·팀컬러 없음)은 생략한다. t는 비교 화면과 같은 꼴. */
/** 선수 상세 탭(?tab=). 첫 값이 기본. */
export const DETAIL_TABS = ["ability", "pos", "pay", "enh"] as const;
export type DetailTab = (typeof DETAIL_TABS)[number];
export const parseTab = (v: unknown): DetailTab => (DETAIL_TABS as readonly unknown[]).includes(Array.isArray(v) ? v[0] : v) ? ((Array.isArray(v) ? v[0] : v) as DetailTab) : "ability";

export function detailHref(spid: number, lv: number, adapt: number, tc: SlotColors, tab?: string) {
  const q = new URLSearchParams();
  if (tab && tab !== DETAIL_TABS[0]) q.set("tab", tab);
  if (lv > 1) q.set("lv", String(lv));
  if (adapt > 1) q.set("a", String(adapt));
  const t = colorsParam(tc);
  if (t !== "0.0_0.0_0.0") q.set("t", t);
  const s = q.toString();
  return `/player/${spid}${s ? `?${s}` : ""}`;
}
