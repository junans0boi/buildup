import { STAT_NAMES, type StatName } from "../ovr";
import { ORIGIN, StopError, TIMEOUT_MS, type Db, type Requester } from "./collect";
import { blockReason, FormatError } from "./parse";

// 데이터센터 팀컬러 효과 표(GET /datacenter/teamcolor 목록, GET /datacenter/TeamColorDetail 상세).
// 수집은 scripts/collect-team-colors.mts가 분산 수집기와 따로 한다.

/** 데이터센터 목록 필터의 공식 값(data-no). 소속 = club·nation·special, 특성 = relation, 강화 = grade. */
export const CATEGORIES = ["affiliation", "feature", "enhance"] as const;
export const TYPES = ["club", "nation", "grade", "relation", "special"] as const;
export type Category = (typeof CATEGORIES)[number];
export type Type = (typeof TYPES)[number];

export const listPath = (filter: { category: Category } | { type: Type }) =>
  "category" in filter ? `/datacenter/teamcolor?strTeamColorCategory=,${filter.category},` : `/datacenter/teamcolor?strTeamColorType=,${filter.type},`;
export const detailPath = (id: number) => `/datacenter/TeamColorDetail?teamcolorid=${id}`;

/** 단계 하나. need명 이상이면 전체 능력치 +ovr, 세부 능력치 +stats. */
export interface Level { need: number; ovr: number; stats: Partial<Record<StatName, number>> }
export interface TeamColorDetail { id: number; name: string; description: string; minGrade: number | null; levels: Level[] }

/** 목록 페이지의 팀컬러 id. 같은 id가 여러 번(대표·단계별) 나올 수 있어 중복을 뺀다. */
export function parseTeamColorList(html: string): number[] {
  const ids = [...html.matchAll(/GetTeamColorDetail\((\d+)\)/g)].map((m) => Number(m[1]));
  if (!ids.length && !/teamcolor_item|search_teamcolor_type/.test(html)) throw new FormatError("팀컬러 목록 형식이 바뀌었습니다(항목·필터 없음).");
  return [...new Set(ids)];
}

const strip = (s: string) => s.replace(/<[^>]*>/g, "").trim();

export function parseTeamColorDetail(html: string, id: number): TeamColorDetail {
  const head = html.match(/<div class="tit"><strong>([^<]*?)\s*:\s*<\/strong><span>([^<]*)<\/span>/);
  if (!head) throw new FormatError(`팀컬러 ${id}: 이름 영역이 없습니다.`);
  const top = html.split('class="content_bottom"')[0];
  // 단계 클래스는 종류마다 다르다: 소속 lv1, 강화 lvu1, 관계 lvs1.
  const levels = top.split(/<div class="level [^"]*">/).slice(1).map((block): Level => {
    const need = Number(block.match(/<div class="num">(\d+)<\/div>/)?.[1]);
    if (!need) throw new FormatError(`팀컬러 ${id}: 단계 인원이 없습니다.`);
    const level: Level = { need, ovr: 0, stats: {} };
    for (const [, li] of block.matchAll(/<li>([\s\S]*?)<\/li>/g)) {
      const t = strip(li);
      if (t === "-" || t === "") continue;
      const m = t.match(/^(.+?)\s*\+(\d+)$/);
      if (!m) throw new FormatError(`팀컬러 ${id}: 효과 "${t}"를 읽지 못했습니다.`);
      if (m[1] === "전체 능력치") level.ovr = Number(m[2]);
      else if ((STAT_NAMES as readonly string[]).includes(m[1])) level.stats[m[1] as StatName] = Number(m[2]);
      else throw new FormatError(`팀컬러 ${id}: 모르는 능력치 "${m[1]}"`);
    }
    return level;
  });
  // 단계 블록이 하나도 없으면 효과 없는 팀컬러로 보고 빈 배열. 적용조건 영역조차 없으면 형식 변경.
  if (!levels.length && !top.includes('class="content_header"')) throw new FormatError(`팀컬러 ${id}: 적용조건 영역이 없습니다.`);
  const description = head[2].trim();
  const grade = description.match(/(\d+)강 이상/);
  return { id, name: head[1].trim(), description, minGrade: grade ? Number(grade[1]) : null, levels };
}

export const COLLECTOR = "team-color";
const XHR = { "X-Requested-With": "XMLHttpRequest", Referer: `${ORIGIN}/datacenter/teamcolor` };

export const TC_SQL = {
  done: "select id from team_color",
  save: `insert into team_color (id, name, category, type, description, min_grade, levels, fetched_at)
    values ($1, $2, $3, $4, $5, $6, $7, now())
    on conflict (id) do update set name = excluded.name, category = excluded.category, type = excluded.type, description = excluded.description,
      min_grade = excluded.min_grade, levels = excluded.levels, fetched_at = now()`,
  log: "insert into datacenter_request_log (collector, spid, status, bytes, ms, result, detail) values ($1, $2, $3, $4, $5, $6, $7)",
} as const;

/**
 * 목록 8장(종류 3 + 타입 5)으로 id마다 종류·타입을 정하고, 아직 없는 id만 상세를 받는다(끊겨도 이어 받기).
 * 차단·시간 초과·형식 오류면 이 수집만 멈춘다. 분산 수집기의 전역 중지 플래그는 켜지 않는다.
 */
export async function collectTeamColors(db: Db, req: Requester): Promise<{ saved: number; requests: number; stopped: string | null }> {
  let saved = 0;
  async function get(path: string, id: number | null, headers?: Record<string, string>) {
    const log = (status: number | null, bytes: number | null, ms: number | null, result: string, detail: string) =>
      db.query(TC_SQL.log, [COLLECTOR, id, status, bytes, ms, result, detail]);
    let r;
    try {
      r = await req.get(path, headers);
    } catch (e) {
      if (e instanceof StopError) throw e;
      const timeout = (e as Error).name === "TimeoutError";
      await log(null, null, null, timeout ? "slow" : "error", `${path} ${(e as Error).message}`);
      throw new StopError(`${path}: ${timeout ? `${TIMEOUT_MS / 1000}초 안에 응답 없음` : `요청 실패 ${(e as Error).message}`}`);
    }
    const bytes = Buffer.byteLength(r.body);
    const block = blockReason(r.status, r.body);
    await log(r.status, bytes, r.ms, block ? "block" : "ok", block ? `${path} ${block}` : path);
    if (block) throw new StopError(`${path}: ${block}`);
    return r.body;
  }
  try {
    const done = new Set((await db.query(TC_SQL.done)).rows.map((r) => Number(r.id)));
    const category = new Map<number, Category>();
    const type = new Map<number, Type>();
    for (const c of CATEGORIES) for (const id of parseTeamColorList(await get(listPath({ category: c }), null))) category.set(id, c);
    for (const t of TYPES) for (const id of parseTeamColorList(await get(listPath({ type: t }), null))) type.set(id, t);
    for (const id of new Set([...category.keys(), ...type.keys()])) {
      if (done.has(id)) continue;
      const d = parseTeamColorDetail(await get(detailPath(id), id, XHR), id);
      await db.query(TC_SQL.save, [id, d.name, category.get(id) ?? null, type.get(id) ?? null, d.description, d.minGrade, JSON.stringify(d.levels)]);
      saved++;
    }
    return { saved, requests: req.count, stopped: null };
  } catch (e) {
    if (e instanceof FormatError) await db.query(TC_SQL.log, [COLLECTOR, null, null, null, null, "format", e.message]);
    else if (!(e instanceof StopError)) throw e;
    return { saved, requests: req.count, stopped: (e as Error).message };
  }
}
