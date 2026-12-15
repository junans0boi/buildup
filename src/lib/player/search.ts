import { adaptBonus, MAX_ADAPT } from "../teamcolor/real";
import { enhanceBonus, isPosition, MAX_LV, type Position } from "./ability";

// 결과 카드마다 능력치 34개·팀컬러를 실어 실제 OVR을 화면에서 계산하므로 30에서 줄였다
export const PAGE_SIZE = 20;

/** 데이터센터 수집 카드에만 걸리는 필터. 하나라도 있으면 수집 안 된 카드는 빠진다. */
export interface AbilityFilter {
  pos: Position | null;
  ovrMin: number | null;
  ovrMax: number | null;
  payMin: number | null;
  payMax: number | null;
  foot: "L" | "R" | null;
  trait: string | null;
}

export interface SearchParams extends AbilityFilter {
  q: string;
  classId: number | null;
  page: number;
  /** 목록 OVR을 볼 강화·적응도. 모든 능력치에 같은 값이 더해지므로 OVR도 그만큼 오른다(팀컬러는 카드마다 달라 넣지 않는다). */
  lv: number;
  adapt: number;
}

/** 강화 + 적응도로 목록 OVR에 더할 값. OVR 필터도 이만큼 옮겨 1강 값과 비교한다. */
export const listBonus = (p: Pick<SearchParams, "lv" | "adapt">) => enhanceBonus(p.lv) + adaptBonus(p.adapt);

const FILTER_KEYS = ["pos", "ovrMin", "ovrMax", "payMin", "payMax", "foot", "trait"] as const;
export const hasAbilityFilter = (p: AbilityFilter) => FILTER_KEYS.some((k) => p[k] !== null);

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const int = (v: string | undefined, min: number, max: number) => {
  if (!v) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

/** URL 쿼리를 검증된 값으로 바꾼다. 이상한 값은 기본값으로 떨어진다. */
export function parseSearchParams(raw: Record<string, string | string[] | undefined>): SearchParams {
  const q = (first(raw.q) ?? "").trim().slice(0, 40);
  const c = Number(first(raw.class));
  const p = Number(first(raw.page));
  const pos = first(raw.pos);
  const foot = first(raw.foot);
  const trait = (first(raw.trait) ?? "").trim().slice(0, 40);
  return {
    q,
    classId: Number.isInteger(c) && c > 0 ? c : null,
    page: Number.isInteger(p) && p >= 1 && p <= 10_000 ? p : 1,
    pos: isPosition(pos) ? pos : null,
    ovrMin: int(first(raw.ovrMin), 1, 300),
    ovrMax: int(first(raw.ovrMax), 1, 300),
    payMin: int(first(raw.payMin), 1, 99),
    payMax: int(first(raw.payMax), 1, 99),
    foot: foot === "L" || foot === "R" ? foot : null,
    trait: trait || null,
    lv: int(first(raw.lv), 1, MAX_LV) ?? 1,
    adapt: int(first(raw.a), 1, MAX_ADAPT) ?? 1,
  };
}

/** ILIKE의 %, _, \ 를 글자 그대로 찾도록 막는다. */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");

/**
 * 검색 SQL과 값. 이름·시즌 조건이 모두 없으면 전체 목록이다.
 * 능력치 필터가 있으면 datacenter_player에 있는 카드만, OVR 높은 순으로.
 * OVR은 고른 포지션(없으면 카드 대표 포지션)의 넥슨 1강 값이다. OVR 필터는 고른 강화·적응도 기준이라 그만큼 빼서 비교한다.
 */
export function buildSearchQuery(params: SearchParams) {
  const { q, classId, page } = params;
  const values: unknown[] = [params.pos];
  const where: string[] = [];
  const add = (cond: (n: string) => string, v: unknown) => {
    values.push(v);
    where.push(cond(`$${values.length}`));
  };
  const ovr = "(d.position_ovr ->> coalesce($1::text, d.position))::int";
  const filtering = hasAbilityFilter(params);
  if (filtering) where.push("d.spid is not null");
  if (params.pos) where.push("d.position = $1");
  const bonus = listBonus(params);
  if (params.ovrMin !== null) add((n) => `${ovr} >= ${n}`, params.ovrMin - bonus);
  if (params.ovrMax !== null) add((n) => `${ovr} <= ${n}`, params.ovrMax - bonus);
  if (params.payMin !== null) add((n) => `d.pay >= ${n}`, params.payMin);
  if (params.payMax !== null) add((n) => `d.pay <= ${n}`, params.payMax);
  if (params.foot) add((n) => `d.foot = ${n}`, params.foot);
  if (params.trait) add((n) => `${n} = any(d.traits)`, params.trait);
  if (q) add((n) => `p.name ilike ${n}`, `%${escapeLike(q)}%`);
  if (classId !== null) add((n) => `p.class_id = ${n}`, classId);
  const cond = where.length ? `where ${where.join(" and ")}` : "";
  values.push(q);
  const exact = `$${values.length}`;
  values.push(PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const sql = `select p.spid, p.name, p.class_id, p.pid, c.name as class_name, c.img as class_img, count(*) over()::int as total,
      d.position, ${ovr} as ovr, d.pay, d.stats, d.position_ovr, d.team_colors, d.height, d.weight, d.foot_left, d.foot_right
    from meta_player p left join meta_class c on c.id = p.class_id left join datacenter_player d on d.spid = p.spid ${cond}
    order by (p.name = ${exact}) desc, ${filtering ? "ovr desc nulls last, " : ""}p.name, p.spid limit $${values.length - 1} offset $${values.length}`;
  return { sql, values };
}

/** "26 LIVE (26 LIVE)"처럼 같은 말이 괄호로 반복된 클래스 이름을 줄인다. */
export function shortClassName(name: string | null | undefined) {
  if (!name) return "?";
  const m = name.match(/^(.*) \((.*)\)$/);
  return m && m[1] === m[2] ? m[1] : name;
}

// p{spid}.png는 403이고 p{pid}.png만 열린다(2026-12-10 확인). 시즌별 사진이 아니라 선수 공통 사진이다.
export const playerImageUrl = (spid: number) => `https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/players/p${spid % 1_000_000}.png`;

export function pageHref(p: SearchParams, page: number) {
  const u = new URLSearchParams();
  if (p.q) u.set("q", p.q);
  if (p.classId !== null) u.set("class", String(p.classId));
  for (const k of FILTER_KEYS) if (p[k] !== null) u.set(k, String(p[k]));
  if (p.lv > 1) u.set("lv", String(p.lv));
  if (p.adapt > 1) u.set("a", String(p.adapt));
  if (page > 1) u.set("page", String(page));
  const s = u.toString();
  return s ? `/player?${s}` : "/player";
}
