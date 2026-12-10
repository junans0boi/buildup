import { createPool } from "@/db/pool";
import type { RankerStats } from "@/lib/nexon/ranker";
import { buildSearchQuery, type SearchParams } from "./search";
import { byRelease } from "./season";

export interface PlayerRow { spid: number; name: string; classId: number; pid: number; className: string | null; classImg: string | null }
type Row = Record<string, unknown>;

async function withPool<T>(fn: (query: (sql: string, values?: unknown[]) => Promise<{ rows: Row[] }>) => Promise<T>): Promise<T> {
  const pool = createPool();
  try {
    return await fn((sql, values) => pool.query(sql, values));
  } finally {
    await pool.end();
  }
}

const toRow = (r: Row): PlayerRow => ({
  spid: r.spid as number, name: r.name as string, classId: r.class_id as number, pid: r.pid as number, className: (r.class_name as string | null) ?? null,
  classImg: (r.class_img as string | null) ?? null,
});

const SELECT = "select p.spid, p.name, p.class_id, p.pid, c.name as class_name, c.img as class_img from meta_player p left join meta_class c on c.id = p.class_id";

export const listClasses = () =>
  withPool(async (query) => (await query("select id, name, img from meta_class")).rows as { id: number; name: string; img: string | null }[]);

export const searchPlayers = (p: SearchParams) =>
  withPool(async (query) => {
    const { sql, values } = buildSearchQuery(p);
    const rows = (await query(sql, values)).rows;
    return { rows: rows.map(toRow), total: (rows[0]?.total as number | undefined) ?? 0 };
  });

export const getPlayer = (spid: number) =>
  withPool(async (query) => {
    const r = (await query(`${SELECT} where p.spid = $1`, [spid])).rows[0];
    if (!r) return null;
    const [cards, ranker] = await Promise.all([
      query(`${SELECT} where p.pid = $1`, [r.pid]),
      query(
        `select mp.name as position_name, r.match_count, r.stats, r.create_date from ranker_stat r
         join meta_position mp on mp.id = r.position where r.match_type = 50 and r.spid = $1 order by r.match_count desc, r.position`,
        [spid],
      ),
    ]);
    return {
      player: toRow(r),
      cards: cards.rows.map(toRow).sort((a, b) => byRelease({ id: a.classId, name: a.className }, { id: b.classId, name: b.className })),
      ranker: ranker.rows.map((x) => ({ positionName: x.position_name as string, matchCount: x.match_count as number, stats: x.stats as RankerStats, createDate: x.create_date as string })),
    };
  });

/** 검색 전 첫 화면. 랭커 경기 기록이 있는 카드를 기록 경기 수가 많은 순으로. 공식경기(50)만. */
export const listRankerCards = (limit = 30) =>
  withPool(async (query) => {
    const rows = (await query(
      `select r.spid, p.name, p.class_id, p.pid, c.name as class_name, c.img as class_img,
              sum(r.match_count)::int as matches, (array_agg(mp.name order by r.match_count desc, r.position))[1] as position_name
       from ranker_stat r join meta_player p on p.spid = r.spid left join meta_class c on c.id = p.class_id
       join meta_position mp on mp.id = r.position
       where r.match_type = 50 group by r.spid, p.name, p.class_id, p.pid, c.name, c.img
       order by matches desc, r.spid limit $1`,
      [limit],
    )).rows;
    return rows.map((x) => ({ ...toRow(x), matches: x.matches as number, positionName: x.position_name as string }));
  });
