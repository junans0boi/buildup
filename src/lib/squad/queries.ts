import { withPool, type Ability } from "../player/queries";
import type { TeamColor } from "../datacenter/parse";

export interface SquadCard {
  spid: number;
  name: string;
  className: string | null;
  classImg: string | null;
  /** 데이터센터에서 아직 모으지 않은 카드면 null. */
  ability: Pick<Ability, "stats" | "position" | "positionOvr" | "pay" | "traits"> | null;
  /** 카드가 속한 소속·관계 팀컬러. 데이터센터에서 아직 못 받았으면 null. */
  teamColors: TeamColor[] | null;
}

/** 스쿼드에 놓인 카드들. 없는 spid는 빠진다. */
export const squadCards = (spids: number[]) =>
  spids.length === 0
    ? Promise.resolve(new Map<number, SquadCard>())
    : withPool(async (query) => {
        const rows = (await query(
          `select p.spid, p.name, c.name as class_name, c.img as class_img, d.spid is not null as has, d.stats, d.position, d.position_ovr, d.pay, d.traits, d.team_colors
           from meta_player p left join meta_class c on c.id = p.class_id left join datacenter_player d on d.spid = p.spid where p.spid = any($1)`,
          [spids],
        )).rows;
        return new Map(rows.map((r) => [r.spid as number, {
          spid: r.spid as number, name: r.name as string, className: (r.class_name as string | null) ?? null, classImg: (r.class_img as string | null) ?? null,
          ability: r.has ? {
            stats: r.stats as Ability["stats"], position: (r.position as string | null) ?? null, positionOvr: (r.position_ovr as Record<string, number> | null) ?? {},
            pay: (r.pay as number | null) ?? null, traits: (r.traits as string[] | null) ?? [],
          } : null,
          teamColors: (r.team_colors as TeamColor[] | null) ?? null,
        } satisfies SquadCard]));
      });

/**
 * 같은 포지션 랭커 카드들이 많이 가진 기본 특성.
 * 표본: 랭커 통계(ranker_stat, 공식경기 50·감독모드 52)에서 그 포지션에 쓰인 카드 중 데이터센터에서 모은 카드.
 * 카드의 기본 특성(datacenter_player.traits)이지 랭커가 실제로 단 획득 특성이 아니다.
 */
export const positionTraits = (positions: string[], matchType: 50 | 52 = 50, limit = 6) =>
  withPool(async (query) => {
    const rows = (await query(
      `with cards as (
         select distinct r.spid from ranker_stat r join meta_position mp on mp.id = r.position join datacenter_player d on d.spid = r.spid
         where r.match_type = $3 and mp.name = any($1))
       select (select count(*)::int from cards) as total, t.trait, count(*)::int as n
       from cards join datacenter_player d using (spid) left join lateral unnest(d.traits) as t(trait) on true
       group by t.trait order by n desc, t.trait limit $2`,
      [positions, limit + 1, matchType],
    )).rows;
    return {
      total: (rows[0]?.total as number | undefined) ?? 0,
      traits: rows.filter((r) => r.trait !== null).slice(0, limit).map((r) => ({ trait: r.trait as string, n: r.n as number })),
    };
  });

/** 선수 고르기 첫 화면: 공식경기 랭커가 그 자리(좌우 포함)에 많이 쓴 카드 spid. */
export const rankerSpidsAt = (positions: string[], limit = 40) =>
  withPool(async (query) =>
    (await query(
      `select r.spid from ranker_stat r join meta_position mp on mp.id = r.position
       where r.match_type = 50 and mp.name = any($1) group by r.spid order by sum(r.match_count) desc, r.spid limit $2`,
      [positions, limit],
    )).rows.map((r) => r.spid as number));

/** 미니페이스 후보: 같은 선수(pid)의 다른 시즌 카드. 최신 시즌(큰 spid) 먼저. */
export const facesOf = (spid: number) =>
  withPool(async (query) =>
    (await query(
      `select p.spid, c.name as class_name from meta_player p left join meta_class c on c.id = p.class_id
       where p.pid = (select pid from meta_player where spid = $1) order by p.spid desc limit 40`,
      [spid],
    )).rows.map((r) => ({ spid: r.spid as number, className: (r.class_name as string | null) ?? null })));
