import { createPool } from "@/db/pool";
import type { RankerStats } from "@/lib/nexon/ranker";
import { GROUPS, type GroupKey } from "./tier";

export interface TierRow {
  spid: number;
  name: string;
  className: string | null;
  /** 시즌 로고(Open API class.json의 classImg). seasonid.json은 2026-11 제공 종료. */
  classImg: string | null;
  positionName: string;
  matchCount: number;
  stats: RankerStats;
}

export async function listRankerStats(group: GroupKey) {
  const pool = createPool();
  try {
    const [list, meta] = await Promise.all([
      pool.query(
        `select r.spid, p.name, c.name as class_name, c.img as class_img, mp.name as position_name, r.match_count, r.stats
         from ranker_stat r
         join meta_player p on p.spid = r.spid
         left join meta_class c on c.id = p.class_id
         join meta_position mp on mp.id = r.position
         where r.match_type = 50 and r.position = any($1::int[])
         order by r.spid, r.position`,
        [GROUPS[group].positions],
      ),
      pool.query("select count(*)::int as total, max(create_date) as create_date, max(collected_at) as collected_at from ranker_stat where match_type = 50"),
    ]);
    const m = meta.rows[0];
    return {
      rows: list.rows.map((r): TierRow => ({ spid: r.spid, name: r.name, className: r.class_name, classImg: r.class_img, positionName: r.position_name, matchCount: r.match_count, stats: r.stats })),
      total: m.total as number,
      createDate: m.create_date as string | null,
      collectedAt: m.collected_at as Date | null,
    };
  } finally {
    await pool.end();
  }
}
