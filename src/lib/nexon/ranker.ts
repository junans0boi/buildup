import type { NexonClient } from "./client";

// /fconline/v1/ranker-stats: TOP 10,000 랭커가 그 선수를 그 포지션에 썼을 때의 경기당 평균 기록.
// 필드명은 2026-12-10에 실제 응답을 받아 확인했다(선수 번호는 match-detail과 달리 소문자 'spid').
// matchCount는 평균을 낸 경기 수로 최대 20이다. 사용률이 아니다. 랭커 기록이 없는 조합은 응답에서 빠진다.
// 형태가 다르면 조용히 넘어가지 않고 throw한다(record.ts와 같은 방식).

type Obj = Record<string, unknown>;
const obj = (name: string, v: unknown): Obj => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(`${name}: 객체가 아닙니다.`);
  return v as Obj;
};
const num = (name: string, r: Obj, k: string) => {
  const v = r[k];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${name}: '${k}'가 숫자가 아닙니다.`);
  return v;
};

export const STAT_KEYS = ["shoot", "effectiveShoot", "assist", "goal", "dribble", "dribbleTry", "dribbleSuccess", "passTry", "passSuccess", "block", "tackle"] as const;
export type RankerStats = Record<(typeof STAT_KEYS)[number], number>;
export interface RankerStat {
  spId: number;
  position: number;
  matchCount: number;
  stats: RankerStats;
  createDate: string;
}
export interface Pair {
  spId: number;
  position: number;
}

export function parseRankerStats(d: unknown): RankerStat[] {
  if (!Array.isArray(d)) throw new Error("ranker-stats: 배열이 아닙니다.");
  return d.map((x) => {
    const r = obj("ranker-stats", x);
    const s = obj("ranker-stats.status", r.status);
    if (typeof r.createDate !== "string") throw new Error("ranker-stats: 'createDate'가 문자열이 아닙니다.");
    const matchCount = num("ranker-stats.status", s, "matchCount");
    if (!Number.isInteger(matchCount) || matchCount < 0) throw new Error(`ranker-stats.status: 'matchCount'가 0 이상의 정수가 아닙니다(${matchCount}).`);
    return {
      spId: num("ranker-stats", r, "spid"),
      position: num("ranker-stats", r, "spPosition"),
      matchCount,
      stats: Object.fromEntries(STAT_KEYS.map((k) => [k, num("ranker-stats.status", s, k)])) as RankerStats,
      createDate: r.createDate,
    };
  });
}

/** 공식 문서 권장: 한 번에 50명까지. */
export const CHUNK = 50;

export interface RankerDb {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

/**
 * 조회할 (선수, 포지션) 후보. ranker-stats는 선수를 지정해야만 답하므로 후보 목록이 필요하다.
 * shortcut: 후보는 전적 검색으로 캐시된 경기(api_cache)에 선발로 나온 조합뿐이다. 랭커가 쓰지만 여기 없는 선수는 빠진다.
 * 랭커 목록(공식 랭킹)을 쓸 수 있게 되면 랭커 경기에서 후보를 뽑도록 바꾼다.
 */
export async function candidatePairs(db: RankerDb): Promise<Pair[]> {
  const { rows } = await db.query(
    `select distinct (p->>'spId')::int as "spId", (p->>'position')::int as position
     from api_cache, jsonb_array_elements(body->'sides') s, jsonb_array_elements(s->'players') p
     where cache_key like 'v2:detail:%' and (p->>'position')::int <> 28
     order by 1, 2`,
  );
  return rows as unknown as Pair[];
}

export async function saveRankerStats(db: RankerDb, matchType: number, rows: RankerStat[]) {
  if (rows.length === 0) return;
  await db.query(
    `insert into ranker_stat (match_type, spid, position, match_count, stats, create_date, collected_at)
     select $1, x."spId", x.position, x."matchCount", x.stats, x."createDate", now()
     from jsonb_to_recordset($2::jsonb) as x("spId" int, position int, "matchCount" int, stats jsonb, "createDate" text)
     on conflict (match_type, spid, position) do update
       set match_count = excluded.match_count, stats = excluded.stats, create_date = excluded.create_date, collected_at = now()`,
    [matchType, JSON.stringify(rows)],
  );
}

/** 후보를 50개씩 나눠 조회하고 저장한다. 반환값은 호출 수와 저장한 줄 수. */
export async function collectRanker(client: NexonClient, db: RankerDb, opts: { matchType: number; pairs: Pair[]; maxCalls: number }) {
  let calls = 0;
  let saved = 0;
  for (let i = 0; i < opts.pairs.length && calls < opts.maxCalls; i += CHUNK, calls++) {
    const players = opts.pairs.slice(i, i + CHUNK).map((p) => ({ id: p.spId, po: p.position }));
    const rows = parseRankerStats(await client.get<unknown>("/fconline/v1/ranker-stats", { matchtype: String(opts.matchType), players: JSON.stringify(players) }));
    await saveRankerStats(db, opts.matchType, rows);
    saved += rows.length;
  }
  return { calls, saved, skipped: Math.max(0, opts.pairs.length - calls * CHUNK) };
}
