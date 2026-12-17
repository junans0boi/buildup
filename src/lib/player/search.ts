import type { StatName } from "../ovr";
import { adaptBonus, MAX_ADAPT } from "../teamcolor/real";
import { enhanceBonus, MAX_LV } from "./ability";
import { continentOf, nationKey, nationKeysOf, type Continent } from "./continent";

// 결과 카드마다 능력치 34개를 실어 실제 OVR을 화면에서 계산하므로 30에서 줄였다
export const PAGE_SIZE = 20;
/** 더 보기 상한(20 × 10 = 200장). 레퍼런스 3곳처럼 쪽 번호 없이 같은 화면에 이어 붙인다. */
export const MAX_PAGES = 10;

/** 정렬. fcgg(능력치·급여·시세·속력·가속력·이름 칩)·fc-info(속력·가속력 열)와 겹치는 것 중 우리 데이터로 되는 것. 시세는 전 카드 데이터가 없어 뺐다. */
export const SORTS = { ovr: "능력치", pay: "급여", speed: "속력", accel: "가속력", name: "이름" } as const;
export type Sort = keyof typeof SORTS;
const SORT_SQL: Record<Sort, string> = {
  ovr: "ovr desc nulls last",
  pay: "d.pay asc nulls last, ovr desc nulls last",
  speed: "(d.stats ->> '속력')::int desc nulls last",
  accel: "(d.stats ->> '가속력')::int desc nulls last",
  name: "p.name",
};

/**
 * 공식 데이터센터 선수 검색 필터의 포지션 줄(FW·MF·DF·GK)과 칸. 칸 하나가 우리 대표 포지션 여러 개를 덮는다.
 * 공식도 CF 칸이 LF·CF·RF, CB 칸이 LCB·CB·RCB를 묶는다. 우리 데이터의 LF·RF·SW는 가장 가까운 칸에 넣었다.
 */
export const POSITION_ROWS = [
  { label: "FW", cells: { ST: ["ST"], CF: ["CF", "LF", "RF"], LW: ["LW"], RW: ["RW"] } },
  { label: "MF", cells: { CM: ["CM"], CAM: ["CAM"], CDM: ["CDM"], LM: ["LM"], RM: ["RM"] } },
  { label: "DF", cells: { CB: ["CB", "SW"], RB: ["RB"], LB: ["LB"], RWB: ["RWB"], LWB: ["LWB"] } },
  { label: "GK", cells: { GK: ["GK"] } },
] as const;
const CELLS: Record<string, readonly string[]> = Object.assign({}, ...POSITION_ROWS.map((r) => r.cells));
export const POSITION_CELLS = Object.keys(CELLS);

/** 공식 필터 "세부 능력" 목록 순서 그대로. 값은 우리 능력치 이름(datacenter_player.stats 키). */
export const ABILITY_OPTIONS: readonly StatName[] = [
  "속력", "가속력", "골 결정력", "슛 파워", "중거리 슛", "위치 선정", "발리 슛", "페널티 킥", "짧은 패스", "시야", "크로스", "긴 패스", "가로채기", "프리킥", "커브",
  "드리블", "볼 컨트롤", "민첩성", "밸런스", "반응 속도", "대인 수비", "태클", "헤더", "슬라이딩 태클", "몸싸움", "스태미너", "적극성", "점프", "침착성",
  "GK 다이빙", "GK 핸들링", "GK 킥", "GK 반응속도", "GK 위치 선정",
];

/** 공식 "보유 특성" 목록 순서. 이 순서로 DB에 있는 특성을 정렬한다(목록에 없는 새 특성은 뒤로). */
export const TRAIT_ORDER = [
  "크로스 포쳐", "아크로바틱 피니셔", "타이탄", "트릭스터", "레이저 슈터", "프레데터", "GK 데드아이", "커맨더", "스피드스터", "파이터", "라인 브레이커", "블로커", "와일드 태클러",
  "2개의 심장", "체이서", "GK 빠른 반응", "GK 공중볼 장악", "예리한 감아차기", "아웃사이드 슈팅/크로스", "파워 헤더", "중거리 슛 선호", "칩슛 선호", "초 장거리 스로인", "장거리 스로잉",
  "패스 마스터", "긴 패스 선호", "얼리 크로스 선호", "화려한 개인기", "스피드 드리블러", "테크니컬 드리블러", "개인 플레이 선호", "화려한 걷어내기", "슬라이딩 태클 선호", "파울 유도 선호",
  "강철몸", "유리몸", "승부욕", "트러블 메이커", "플레이 메이커", "선호 포지션 고집", "주발 선호", "GK 능숙한 펀칭", "GK 멀리 던지기", "GK 침착한 1:1 수비", "스위퍼 키퍼",
  "GK 소극적 크로스 수비", "GK 적극적 크로스 수비", "GK 공격 가담",
];
export const sortTraits = (ts: string[]) => {
  const i = (t: string) => (TRAIT_ORDER.indexOf(t) + 1 || 999);
  return [...ts].sort((a, b) => i(a) - i(b) || a.localeCompare(b));
};

/** 범위 필터: 공식 슬라이더 양끝 값. 끝값 그대로면 조건이 없는 것으로 본다. */
export const RANGES = { ovr: [0, 200], pay: [4, 99], ab: [40, 200], h: [140, 250], w: [40, 200], by: [1930, 2010] } as const;
/** 공식 "체격" 값. 넥슨 표기 "보통(고유)"의 괄호 앞과 맞춘다. */
export const PHYSIQUES = ["마름", "보통", "건장"] as const;
type Range = { min: number | null; max: number | null };

export interface SearchParams {
  q: string;
  classIds: number[];
  /** 더 보기로 불러온 묶음 수. 목록은 처음부터 page × PAGE_SIZE장을 보여 준다. */
  page: number;
  sort: Sort;
  /** 강화. 목록 OVR·OVR 조건·세부 능력 조건이 이 단계 기준이다. 1은 공식의 "-"(고르지 않음)와 같다. */
  lv: number;
  /** 목록 카드 기본 적응도. 공식 필터에는 없고 예전 링크(?a=)만 받는다. */
  adapt: number;
  positions: string[];
  ovr: Range;
  pay: Range;
  abilities: ({ stat: StatName } & Range)[];
  traits: string[];
  notTraits: string[];
  height: Range;
  weight: Range;
  foot: "L" | "R" | null;
  weak: number | null;
  tc: number | null;
  league: number | null;
  club: number | null;
  continent: Continent | null;
  /** 국적 이름. 팀컬러(2xxx)와 datacenter_nation은 번호 체계가 달라 이름으로 맞춘다. */
  nation: string | null;
  birth: Range;
  physique: string[];
  /** 개인기 별 수(그 수와 같은 카드). */
  skill: number | null;
  reputation: string | null;
}

/** 강화 + 적응도로 목록 OVR·능력치에 더할 값. 조건도 이만큼 옮겨 1강 값과 비교한다. */
export const listBonus = (p: Pick<SearchParams, "lv" | "adapt">) => enhanceBonus(p.lv) + adaptBonus(p.adapt);

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const all = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const int = (v: string | undefined, min: number, max: number) => {
  if (!v) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};
const range = (raw: Raw, key: string, [lo, hi]: readonly [number, number]): Range => {
  const min = int(first(raw[`${key}Min`]), lo, hi), max = int(first(raw[`${key}Max`]), lo, hi);
  return { min: min === lo ? null : min, max: max === hi ? null : max };
};
const isStat = (v: unknown): v is StatName => (ABILITY_OPTIONS as readonly unknown[]).includes(v);
const text = (v: string | undefined) => (v ?? "").trim().slice(0, 40);
const uniq = <T,>(xs: T[]) => [...new Set(xs)];

/** URL 쿼리를 검증된 값으로 바꾼다. 이상한 값은 버린다. */
export function parseSearchParams(raw: Raw): SearchParams {
  const p = Number(first(raw.page));
  const foot = first(raw.foot);
  const triple = (k: string) => uniq([1, 2, 3].map((i) => text(first(raw[`${k}${i}`]))).filter(Boolean));
  return {
    q: text(first(raw.q)),
    classIds: uniq(all(raw.class).map(Number).filter((n) => Number.isInteger(n) && n > 0)).slice(0, 200),
    page: Number.isInteger(p) && p >= 1 ? Math.min(p, MAX_PAGES) : 1,
    sort: (Object.keys(SORTS) as Sort[]).find((k) => k === first(raw.sort)) ?? "ovr",
    lv: int(first(raw.lv), 1, MAX_LV) ?? 1,
    adapt: int(first(raw.a), 1, MAX_ADAPT) ?? 1,
    positions: uniq(all(raw.pos).filter((x) => x in CELLS)),
    ovr: range(raw, "ovr", RANGES.ovr),
    pay: range(raw, "pay", RANGES.pay),
    abilities: [1, 2, 3].flatMap((i) => {
      const stat = first(raw[`ab${i}`]);
      return isStat(stat) ? [{ stat, ...range(raw, `ab${i}`, RANGES.ab) }] : [];
    }),
    traits: triple("t"),
    notTraits: triple("nt"),
    height: range(raw, "h", RANGES.h),
    weight: range(raw, "w", RANGES.w),
    foot: foot === "L" || foot === "R" ? foot : null,
    weak: int(first(raw.weak), 1, 5),
    tc: int(first(raw.tc), 1, 1_000_000),
    league: int(first(raw.lg), 0, 1_000_000),
    club: int(first(raw.club), 0, 10_000_000),
    continent: (int(first(raw.ct), 2, 7) as Continent | null) ?? null,
    nation: text(first(raw.nat)) || null,
    birth: range(raw, "by", RANGES.by),
    physique: uniq(all(raw.bd).filter((x) => (PHYSIQUES as readonly string[]).includes(x))),
    skill: int(first(raw.sm), 1, 5),
    reputation: text(first(raw.rep)) || null,
  };
}

const on = (r: Range) => r.min !== null || r.max !== null;
/** 데이터센터 수집 카드에만 걸리는 조건(이름·클래스·강화 말고 전부)이 몇 개 켜졌는지. 상세 검색 +N에도 쓴다. */
export function filterCount(p: SearchParams) {
  return [p.positions.length > 0, on(p.ovr), on(p.pay), on(p.height), on(p.weight), p.foot, p.weak, p.tc,
    p.league !== null, p.club !== null, p.continent, p.nation !== null, on(p.birth), p.physique.length > 0, p.skill, p.reputation].filter(Boolean).length
    + p.abilities.filter(on).length + p.traits.length + p.notTraits.length;
}
/** 상세 검색 +N: 이름 말고 켜진 조건 수. */
export const activeCount = (p: SearchParams) => filterCount(p) + (p.classIds.length > 0 ? 1 : 0) + (p.lv > 1 ? 1 : 0);
export const hasAbilityFilter = (p: SearchParams) => filterCount(p) > 0;

/** ILIKE의 %, _, \ 를 글자 그대로 찾도록 막는다. */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");

/** 리그 번호 → 그 리그 클럽 이름. 클럽의 리그는 받은 카드(club_id·league_id)에 가장 많이 나온 리그. */
const CLUBS_OF_LEAGUE = (n: string) => `select c.name from datacenter_player x join datacenter_club c on c.id = x.club_id
  where x.league_id is not null group by c.name having mode() within group (order by x.league_id) = ${n}`;
/** 국적 이름(공백 뺀 꼴) 목록. 카드 팀컬러에 있거나, 같은 선수의 받은 카드 nation_id가 그 이름이면 걸린다. */
const NATION_SQL = (n: string) => `(exists (select 1 from jsonb_array_elements(d.team_colors) e
    where e ->> 'kind' = 'belong' and (e ->> 'id')::int between 2000 and 2999 and regexp_replace(e ->> 'name', '\\s', '', 'g') = any(${n}::text[]))
  or p.pid in (select x.spid % 1000000 from datacenter_player x join datacenter_nation dn on dn.id = x.nation_id
    where regexp_replace(dn.name, '\\s', '', 'g') = any(${n}::text[])))`;

/** 필터 화면 목록. 클럽·국적은 카드 팀컬러 소속(belong)에서, 국적은 datacenter_nation과 이름으로 합친다. 리그는 클럽이 하나라도 이어진 것만. */
export function detailOptions(r: {
  belongs: { id: number; name: string }[];
  nations: string[];
  clubLeagues: { name: string; leagueId: number }[];
  leagues: { id: number; name: string | null; club: string | null }[];
  reputations: string[];
}) {
  // 40xxx에는 클럽 말고 "23 Hard Worker" 같은 영문 특수 팀컬러도 섞여 있다. 클럽 이름은 모두 한글이 들어 있다
  const isClub = (id: number, name: string) => ((id >= 1000 && id < 2000) || (id >= 40000 && id < 41000)) && /[가-힣]/.test(name);
  const leagueOf = new Map(r.clubLeagues.map((c) => [c.name, c.leagueId]));
  const ko = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "ko");
  const clubs = r.belongs.filter((b) => isClub(b.id, b.name)).map((b) => ({ id: b.id, name: b.name, leagueId: leagueOf.get(b.name) ?? null })).sort(ko);
  const mapped = new Set(clubs.map((c) => c.leagueId));
  const byKey = new Map<string, string>();
  for (const n of [...r.belongs.filter((b) => b.id >= 2000 && b.id < 3000).map((b) => b.name), ...r.nations]) if (!byKey.has(nationKey(n))) byKey.set(nationKey(n), n);
  return {
    leagues: r.leagues.filter((l) => mapped.has(l.id)).map((l) => ({ id: l.id, name: l.name ?? `리그 ${l.id}${l.club ? ` (${l.club})` : ""}` })),
    clubs,
    nations: [...byKey.values()].map((name) => ({ name, continent: continentOf(name) })).sort(ko),
    reputations: r.reputations,
  };
}
export type DetailOptions = ReturnType<typeof detailOptions>;

/**
 * 검색 SQL과 값. 기본 정렬은 OVR 높은 순(이름이 똑같은 카드가 맨 앞). 능력치가 수집되지 않은 카드는 OVR이 없어 뒤로 간다.
 * 급여는 낮은 순, 속력·가속력은 높은 순, 이름은 가나다순.
 * OVR은 카드 대표 포지션의 넥슨 1강 값이다. OVR·세부 능력 조건은 고른 강화 기준이라 보너스만큼 빼서 1강 값과 비교한다.
 */
export function buildSearchQuery(params: SearchParams) {
  const values: unknown[] = [];
  const where: string[] = [];
  const add = (cond: (n: string) => string, v: unknown, to = where) => {
    values.push(v);
    to.push(cond(`$${values.length}`));
  };
  const between = (expr: string, r: Range, shift = 0, to = where) => {
    if (r.min !== null) add((n) => `${expr} >= ${n}`, r.min - shift, to);
    if (r.max !== null) add((n) => `${expr} <= ${n}`, r.max - shift, to);
  };
  const ovr = "(d.position_ovr ->> d.position)::int";
  const bonus = listBonus(params);
  if (hasAbilityFilter(params)) where.push("d.spid is not null");
  if (params.positions.length) add((n) => `d.position = any(${n}::text[])`, params.positions.flatMap((c) => CELLS[c]));
  between(ovr, params.ovr, bonus);
  between("d.pay", params.pay);
  // 범위 없이 능력치만 고른 칸은 조건이 아니다(안 쓰는 $n을 넣으면 Postgres가 형을 못 정해 실패한다)
  for (const a of params.abilities.filter(on)) {
    values.push(a.stat);
    between(`(d.stats ->> $${values.length})::int`, a, bonus);
  }
  if (params.traits.length) add((n) => `d.traits @> ${n}::text[]`, params.traits);
  if (params.notTraits.length) add((n) => `not (d.traits && ${n}::text[])`, params.notTraits);
  between("d.height", params.height);
  between("d.weight", params.weight);
  if (params.foot) add((n) => `d.foot = ${n}`, params.foot);
  if (params.weak !== null) add((n) => `(case when d.foot = 'L' then d.foot_right else d.foot_left end) = ${n}`, params.weak);
  if (params.tc !== null) add((n) => `d.team_colors @> jsonb_build_array(jsonb_build_object('id', ${n}::int))`, params.tc);
  // 리그·클럽·국적은 모든 카드에 있는 팀컬러(소속, 경력 클럽 포함)로 찾는다. 클럽 1xxx·40xxx, 국적 2xxx.
  if (params.league !== null) add((n) => `exists (select 1 from jsonb_array_elements(d.team_colors) e where e ->> 'kind' = 'belong' and e ->> 'name' in (${CLUBS_OF_LEAGUE(n)}))`, params.league);
  if (params.club !== null) add((n) => `d.team_colors @> jsonb_build_array(jsonb_build_object('id', ${n}::int))`, params.club);
  if (params.continent) add(NATION_SQL, nationKeysOf(params.continent));
  if (params.nation) add(NATION_SQL, [nationKey(params.nation)]);
  // 출생·체격·개인기·명성은 선수(pid)마다 한 장만 받으므로, 같은 선수의 받은 카드로 그 선수의 모든 카드를 거른다.
  // shortcut: skill_move/physique/reputation can differ per card; uses the player's collected card, per-card collect if users report mismatches
  const per: string[] = [];
  between("extract(year from x.birth)", params.birth, 0, per);
  if (params.physique.length) add((n) => `split_part(x.physique, '(', 1) = any(${n}::text[])`, params.physique, per);
  if (params.skill !== null) add((n) => `x.skill_move = ${n}`, params.skill, per);
  if (params.reputation) add((n) => `x.reputation = ${n}`, params.reputation, per);
  if (per.length) where.push(`p.pid in (select x.spid % 1000000 from datacenter_player x where ${per.join(" and ")})`);
  if (params.q) add((n) => `p.name ilike ${n}`, `%${escapeLike(params.q)}%`);
  if (params.classIds.length) add((n) => `p.class_id = any(${n}::int[])`, params.classIds);
  const cond = where.length ? `where ${where.join(" and ")}` : "";
  values.push(params.q);
  const exact = `$${values.length}`;
  values.push(PAGE_SIZE * params.page);
  const sql = `select p.spid, p.name, p.class_id, p.pid, c.name as class_name, c.img as class_img, count(*) over()::int as total,
      d.position, ${ovr} as ovr, d.pay, d.stats, d.position_ovr, d.team_colors, d.height, d.weight, d.foot_left, d.foot_right
    from meta_player p left join meta_class c on c.id = p.class_id left join datacenter_player d on d.spid = p.spid ${cond}
    order by (p.name = ${exact}) desc, ${SORT_SQL[params.sort]}, p.name, p.spid limit $${values.length}`;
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

/** 검색 상태 → 쿼리. 폼이 보내는 이름과 같다(기본값은 빼서 주소를 짧게). */
export function toQuery(p: SearchParams, page = 1) {
  const u = new URLSearchParams();
  const r = (k: string, x: Range) => {
    if (x.min !== null) u.set(`${k}Min`, String(x.min));
    if (x.max !== null) u.set(`${k}Max`, String(x.max));
  };
  if (p.q) u.set("q", p.q);
  for (const c of p.classIds) u.append("class", String(c));
  for (const c of p.positions) u.append("pos", c);
  if (p.lv > 1) u.set("lv", String(p.lv));
  if (p.adapt > 1) u.set("a", String(p.adapt));
  r("ovr", p.ovr);
  r("pay", p.pay);
  p.abilities.forEach((a, i) => {
    u.set(`ab${i + 1}`, a.stat);
    r(`ab${i + 1}`, a);
  });
  p.traits.forEach((t, i) => u.set(`t${i + 1}`, t));
  p.notTraits.forEach((t, i) => u.set(`nt${i + 1}`, t));
  r("h", p.height);
  r("w", p.weight);
  if (p.foot) u.set("foot", p.foot);
  if (p.weak !== null) u.set("weak", String(p.weak));
  if (p.tc !== null) u.set("tc", String(p.tc));
  if (p.league !== null) u.set("lg", String(p.league));
  if (p.club !== null) u.set("club", String(p.club));
  if (p.continent) u.set("ct", String(p.continent));
  if (p.nation) u.set("nat", p.nation);
  r("by", p.birth);
  for (const x of p.physique) u.append("bd", x);
  if (p.skill !== null) u.set("sm", String(p.skill));
  if (p.reputation) u.set("rep", p.reputation);
  if (p.sort !== "ovr") u.set("sort", p.sort);
  if (page > 1) u.set("page", String(page));
  return u.toString();
}

export function pageHref(p: SearchParams, page: number) {
  const s = toQuery(p, page);
  return s ? `/player?${s}` : "/player";
}
