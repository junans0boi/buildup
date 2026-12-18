import { createPool } from "@/db/pool";
import type { TeamColor } from "@/lib/datacenter/parse";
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
  /** 데이터센터에서 받은 팀컬러. 아직 못 받았으면 null. */
  teamColors: TeamColor[] | null;
  /** 데이터센터 1강 포지션별 OVR·급여. 아직 못 받았으면 null. */
  positionOvr: Record<string, number> | null;
  pay: number | null;
}

/** 랭커 카드(공식경기)가 가진 팀컬러와 그 카드 수. 소속 먼저, 카드가 많은 순. */
export interface TeamColorOption { id: number; name: string; kind: TeamColor["kind"]; cards: number }

/** teamColor를 주면 그 팀컬러를 가진 카드만. matchType 50 공식경기, 52 감독모드. */
export async function listRankerStats(group: GroupKey, teamColor: number | null = null, matchType: 50 | 52 = 50) {
  const pool = createPool();
  try {
    const [list, meta, colors] = await Promise.all([
      pool.query(
        `select r.spid, p.name, c.name as class_name, c.img as class_img, mp.name as position_name, r.match_count, r.stats, d.team_colors, d.position_ovr, d.pay
         from ranker_stat r
         join meta_player p on p.spid = r.spid
         left join meta_class c on c.id = p.class_id
         join meta_position mp on mp.id = r.position
         left join datacenter_player d on d.spid = r.spid
         where r.match_type = $3 and r.position = any($1::int[])
           and ($2::jsonb is null or d.team_colors @> $2::jsonb)
         order by r.spid, r.position`,
        [GROUPS[group].positions, teamColor === null ? null : JSON.stringify([{ id: teamColor }]), matchType],
      ),
      pool.query("select count(*)::int as total, max(create_date) as create_date, max(collected_at) as collected_at from ranker_stat where match_type = $1", [matchType]),
      pool.query(
        `select (t->>'id')::int as id, t->>'name' as name, t->>'kind' as kind, count(distinct r.spid)::int as cards
         from ranker_stat r
         join datacenter_player d on d.spid = r.spid, jsonb_array_elements(d.team_colors) t
         where r.match_type = $1
         group by 1, 2, 3
         order by kind, cards desc, name`,
        [matchType],
      ),
    ]);
    const m = meta.rows[0];
    return {
      rows: list.rows.map((r): TierRow => ({ spid: r.spid, name: r.name, className: r.class_name, classImg: r.class_img, positionName: r.position_name, matchCount: r.match_count, stats: r.stats, teamColors: r.team_colors, positionOvr: r.position_ovr, pay: r.pay })),
      teamColors: colors.rows as TeamColorOption[],
      total: m.total as number,
      createDate: m.create_date as string | null,
      collectedAt: m.collected_at as Date | null,
    };
  } finally {
    await pool.end();
  }
}
