import { createPool } from "@/db/pool";
import { buildSearchQuery, type SearchParams } from "./search";

export interface PlayerRow { spid: number; name: string; classId: number; pid: number; className: string | null }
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
});

const SELECT = "select p.spid, p.name, p.class_id, p.pid, c.name as class_name from meta_player p left join meta_class c on c.id = p.class_id";

export const listClasses = () =>
  withPool(async (query) => (await query("select id, name from meta_class order by name")).rows as { id: number; name: string }[]);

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
    const cards = (await query(`${SELECT} where p.pid = $1 order by p.class_id`, [r.pid])).rows;
    return { player: toRow(r), cards: cards.map(toRow) };
  });
