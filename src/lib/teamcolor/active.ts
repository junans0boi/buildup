import type { TeamColor } from "../datacenter/parse";
import { effectAt, type ColorRow, type Effect } from "./real";

/**
 * 적용 팀컬러 판정(PLAN 17단계 3). 선발 카드들의 팀컬러 소속과 team_color 표로 켜지는 단계를 센다.
 * - 소속: 단일팀(90000000)·단일국가(91000000)는 클럽·국가가 달라도 같은 id라 빼고, 첫 단계 인원(보통 3명) 미만은 무시한다.
 *   기본은 가장 높은 단계가 켜지는 것, 화면에서 사용자가 바꿀 수 있다.
 * - 특성(관계): 사용자가 켜고 끈다. 켤 수 있는 것만 목록으로 준다.
 * - 강화: 조건 강화 이상인 선발 수로 가장 큰 효과.
 * 효과는 그 팀컬러를 가진 카드(강화는 조건을 넘는 카드)에만 붙는다.
 * shortcut: 공식 랭커(데이터센터 랭킹)의 실제 팀컬러는 아직 받지 않는다(PLAN 3-(a)). 랭킹 수집이 생기면 그 값을 기본으로.
 */
export const SHARED_IDS = new Set([90000000, 91000000]);

export interface Member { spid: number; grade: number; teamColors: TeamColor[] | null }
export interface Active { id: number; name: string; count: number; effect: Effect; /** 다음 단계까지 필요한 인원(없으면 null) */ next: number | null; minGrade: number | null }
export interface Judged {
  affiliation: Active[];
  feature: Active[];
  enhance: Active | null;
  /** 팀컬러 정보가 없는 선발 수(데이터센터에서 아직 못 받은 카드) */
  unknown: number;
}

function active(row: ColorRow, count: number): Active | null {
  const effect = effectAt(row, count);
  if (!effect) return null;
  return { id: row.id, name: row.name, count, effect, next: row.levels[effect.level]?.need ?? null, minGrade: row.minGrade };
}
/** 높은 단계, 전체 보너스, 인원 순. */
const better = (a: Active, b: Active) => b.effect.level - a.effect.level || b.effect.ovr - a.effect.ovr || b.count - a.count || a.id - b.id;

export function judge(members: Member[], rows: Map<number, ColorRow>): Judged {
  const counts = new Map<number, number>();
  for (const m of members) for (const id of new Set((m.teamColors ?? []).map((t) => t.id))) counts.set(id, (counts.get(id) ?? 0) + 1);
  const of = (category: ColorRow["category"]) =>
    [...counts].flatMap(([id, n]) => {
      const row = rows.get(id);
      const a = row && row.category === category && !SHARED_IDS.has(id) ? active(row, n) : null;
      return a ? [a] : [];
    }).sort(better);
  // shortcut: 조건 강화가 설명문에 없는 강화 팀컬러(초심자 가호 등)는 뺀다. 조건을 알게 되면 min_grade를 채운다.
  const enhance = [...rows.values()].filter((r) => r.category === "enhance" && r.minGrade !== null)
    .flatMap((r) => active(r, members.filter((m) => m.grade >= r.minGrade!).length) ?? []).sort(better)[0] ?? null;
  return { affiliation: of("affiliation"), feature: of("feature"), enhance, unknown: members.filter((m) => !m.teamColors).length };
}

export interface Choice { affiliation: Active | null; feature: Active | null; enhance: Active | null }

/** 사용자가 고른 id가 켜질 수 있으면 그것, 아니면 기본(소속은 첫째, 특성은 꺼짐). 0이면 끔. */
export function choose(j: Judged, pick: { affiliation?: number; feature?: number } = {}): Choice {
  const find = (xs: Active[], id: number | undefined, dflt: Active | null) => (id === undefined ? dflt : xs.find((a) => a.id === id) ?? (id === 0 ? null : dflt));
  return { affiliation: find(j.affiliation, pick.affiliation, j.affiliation[0] ?? null), feature: find(j.feature, pick.feature, null), enhance: j.enhance };
}

const has = (card: Pick<Member, "teamColors">, id: number) => card.teamColors?.some((t) => t.id === id) ?? false;

/** 이 카드에 붙는 효과. grade는 이 카드의 강화(강화 팀컬러 조건). */
export function effectsFor(card: Pick<Member, "teamColors">, grade: number, c: Choice): Effect[] {
  return [
    c.affiliation && has(card, c.affiliation.id) ? c.affiliation.effect : null,
    c.feature && has(card, c.feature.id) ? c.feature.effect : null,
    c.enhance && grade >= (c.enhance.minGrade ?? Infinity) ? c.enhance.effect : null,
  ].filter((e): e is Effect => e !== null);
}

/** 선발에서 out을 빼고 inn을 넣었을 때 그 소속 팀컬러의 인원·단계. */
export function afterSwap(a: Active, row: ColorRow, out: Pick<Member, "teamColors">, inn: Pick<Member, "teamColors">) {
  const count = a.count - (has(out, a.id) ? 1 : 0) + (has(inn, a.id) ? 1 : 0);
  return { count, level: effectAt(row, count)?.level ?? 0 };
}

/** 주소의 tc·tf → choose()에 넘길 값. 숫자가 아니면 기본값. */
export function parsePick(q: Record<string, string | string[] | undefined>) {
  const n = (v: unknown) => {
    const x = Number(Array.isArray(v) ? v[0] : v);
    return v !== undefined && v !== "" && Number.isInteger(x) && x >= 0 ? x : undefined;
  };
  const pick = { affiliation: n(q.tc), feature: n(q.tf) };
  return { pick, inUrl: pick.affiliation !== undefined || pick.feature !== undefined };
}

/** 카드들이 가진 팀컬러 id. */
export const colorIdsOf = (cards: Iterable<{ teamColors: { id: number }[] | null } | undefined>) => [...new Set([...cards].flatMap((c) => c?.teamColors?.map((t) => t.id) ?? []))];
