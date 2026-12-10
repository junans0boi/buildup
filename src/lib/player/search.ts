export const PAGE_SIZE = 30;

export interface SearchParams {
  q: string;
  classId: number | null;
  page: number;
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** URL 쿼리를 검증된 값으로 바꾼다. 이상한 값은 기본값으로 떨어진다. */
export function parseSearchParams(raw: Record<string, string | string[] | undefined>): SearchParams {
  const q = (first(raw.q) ?? "").trim().slice(0, 40);
  const c = Number(first(raw.class));
  const p = Number(first(raw.page));
  return {
    q,
    classId: Number.isInteger(c) && c > 0 ? c : null,
    page: Number.isInteger(p) && p >= 1 && p <= 10_000 ? p : 1,
  };
}

/** ILIKE의 %, _, \ 를 글자 그대로 찾도록 막는다. */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");

/** 검색 SQL과 값. 이름·시즌 조건이 모두 없으면 전체 목록이다. */
export function buildSearchQuery({ q, classId, page }: SearchParams) {
  const where: string[] = [];
  const values: unknown[] = [];
  if (q) {
    values.push(`%${escapeLike(q)}%`);
    where.push(`p.name ilike $${values.length}`);
  }
  if (classId !== null) {
    values.push(classId);
    where.push(`p.class_id = $${values.length}`);
  }
  const cond = where.length ? `where ${where.join(" and ")}` : "";
  values.push(q);
  const exact = `$${values.length}`;
  values.push(PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const sql = `select p.spid, p.name, p.class_id, p.pid, c.name as class_name, c.img as class_img, count(*) over()::int as total
    from meta_player p left join meta_class c on c.id = p.class_id ${cond}
    order by (p.name = ${exact}) desc, p.name, p.spid limit $${values.length - 1} offset $${values.length}`;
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

export function pageHref({ q, classId }: SearchParams, page: number) {
  const u = new URLSearchParams();
  if (q) u.set("q", q);
  if (classId !== null) u.set("class", String(classId));
  if (page > 1) u.set("page", String(page));
  const s = u.toString();
  return s ? `/player?${s}` : "/player";
}
