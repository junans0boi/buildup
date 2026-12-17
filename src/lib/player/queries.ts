import { createPool } from "@/db/pool";
import type { TeamColor } from "../datacenter/parse";
import type { RankerStats } from "@/lib/nexon/ranker";
import type { StatName } from "@/lib/ovr";
import { buildSearchQuery, detailOptions, sortTraits, type SearchParams } from "./search";
import { byRelease } from "./season";

export interface PlayerRow { spid: number; name: string; classId: number; pid: number; className: string | null; classImg: string | null }
type Row = Record<string, unknown>;

export async function withPool<T>(fn: (query: (sql: string, values?: unknown[]) => Promise<{ rows: Row[] }>) => Promise<T>): Promise<T> {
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
    return {
      rows: rows.map((r) => ({
        ...toRow(r), position: (r.position as string | null) ?? null, ovr: (r.ovr as number | null) ?? null, pay: (r.pay as number | null) ?? null,
        stats: (r.stats as Record<StatName, number> | null) ?? null, positionOvr: (r.position_ovr as Record<string, number> | null) ?? {},
        teamColors: (r.team_colors as TeamColor[] | null) ?? null, height: (r.height as number | null) ?? null, weight: (r.weight as number | null) ?? null,
        footLeft: (r.foot_left as number | null) ?? null, footRight: (r.foot_right as number | null) ?? null,
      })),
      total: (rows[0]?.total as number | undefined) ?? 0,
    };
  });

export const getPlayer = (spid: number) =>
  withPool(async (query) => {
    const r = (await query(`${SELECT} where p.spid = $1`, [spid])).rows[0];
    if (!r) return null;
    const [cards, ranker, ability] = await Promise.all([
      query(`${SELECT} where p.pid = $1`, [r.pid]),
      query(
        `select mp.name as position_name, r.match_count, r.stats, r.create_date from ranker_stat r
         join meta_position mp on mp.id = r.position where r.match_type = 50 and r.spid = $1 order by r.match_count desc, r.position`,
        [spid],
      ),
      query(
        `select stats, position, position_ovr, pay, height, weight, foot, foot_left, foot_right, traits, collected_at, team_colors from datacenter_player where spid = $1`,
        [spid],
      ),
    ]);
    const a = ability.rows[0];
    return {
      player: toRow(r),
      cards: cards.rows.map(toRow).sort((a, b) => byRelease({ id: a.classId, name: a.className }, { id: b.classId, name: b.className })),
      ranker: ranker.rows.map((x) => ({ positionName: x.position_name as string, matchCount: x.match_count as number, stats: x.stats as RankerStats, createDate: x.create_date as string })),
      ability: a ? toAbility(a) : null,
      teamColors: (a?.team_colors as TeamColor[] | null | undefined) ?? null,
    };
  });

/** 선수 비교용: 카드 기본 정보와 1강 능력치. 받은 순서대로, 없는 spid는 빠진다. */
export const getCompareCards = (spids: number[]) =>
  withPool(async (query) => {
    const rows = (await query(
      `${SELECT.replace(" from ", ", d.stats, d.position, d.position_ovr, d.pay, d.height, d.weight, d.foot, d.foot_left, d.foot_right, d.traits, d.collected_at, d.team_colors from ")}
       left join datacenter_player d on d.spid = p.spid where p.spid = any($1::int[])`,
      [spids],
    )).rows;
    return spids.flatMap((id) => {
      const r = rows.find((x) => Number(x.spid) === id);
      return r ? [{ player: toRow(r), ability: r.stats ? toAbility(r) : null, teamColors: (r.team_colors as TeamColor[] | null) ?? null }] : [];
    });
  });

/** datacenter_player 한 줄. 형식은 src/lib/datacenter/collect.ts saveAbility. 1강·팀컬러 없음 기준. */
export interface Ability {
  stats: Record<StatName, number>;
  position: string | null;
  positionOvr: Record<string, number>;
  pay: number | null;
  height: number | null;
  weight: number | null;
  foot: "L" | "R" | null;
  footLeft: number | null;
  footRight: number | null;
  traits: string[];
  collectedAt: Date;
}

const toAbility = (a: Row): Ability => ({
  stats: a.stats as Record<StatName, number>,
  position: (a.position as string | null) ?? null,
  positionOvr: (a.position_ovr as Record<string, number> | null) ?? {},
  pay: (a.pay as number | null) ?? null,
  height: (a.height as number | null) ?? null,
  weight: (a.weight as number | null) ?? null,
  foot: (a.foot as "L" | "R" | null) ?? null,
  footLeft: (a.foot_left as number | null) ?? null,
  footRight: (a.foot_right as number | null) ?? null,
  traits: (a.traits as string[] | null) ?? [],
  collectedAt: a.collected_at as Date,
});

/** 필터 화면용: 수집된 카드 수와 그 카드들에 나온 특성 목록. */
export const abilityFilterMeta = () =>
  withPool(async (query) => {
    const [count, traits] = await Promise.all([
      query("select count(*)::int as n from datacenter_player"),
      query("select distinct unnest(traits) as t from datacenter_player order by 1"),
    ]);
    return { collected: count.rows[0].n as number, traits: sortTraits(traits.rows.map((r) => r.t as string)) };
  });

/** 필터 화면용: 소속·특성 팀컬러 전체(강화 팀컬러는 카드에 붙지 않아 뺀다). 이름순. */
export const listTeamColors = () =>
  withPool(async (query) =>
    (await query("select id, name, category from team_color where category in ('affiliation', 'feature') order by name, id")).rows as
      { id: number; name: string; category: "affiliation" | "feature" }[]);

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

/**
 * 급여 탭: 같은 대표 포지션에서 급여가 같거나 낮은데 1강 포지션 OVR이 더 높은 카드(높은 순, 같으면 급여 낮은 순).
 * 같은 강화·적응도면 모든 카드에 같은 보너스가 붙으므로 1강 값끼리 비교해도 순서가 같다(팀컬러는 뺀 기준).
 */
export const cheaperBetter = (spid: number, position: string, pay: number, ovr: number, limit = 5) =>
  withPool(async (query) => {
    const rows = (await query(
      `${SELECT.replace(" from ", ", d.pay, (d.position_ovr ->> d.position)::int as ovr from ")}
       join datacenter_player d on d.spid = p.spid
       where d.position = $1 and d.pay <= $2 and (d.position_ovr ->> d.position)::int > $3 and p.spid <> $4
       order by ovr desc, d.pay, p.spid limit $5`,
      [position, pay, ovr, spid, limit],
    )).rows;
    return rows.map((r) => ({ ...toRow(r), pay: r.pay as number, ovr: r.ovr as number }));
  });

/**
 * 필터 화면용: 리그·클럽·국적·명성 목록(search.ts detailOptions). 클럽·국적은 모든 카드에 있는 팀컬러 소속에서 읽는다.
 * 리그는 이름이 응답에 없어 카드가 가장 많은 클럽 이름을 곁들인다. 명성은 평균 OVR 높은 순(레전더리가 앞).
 */
export const cardDetailMeta = () =>
  withPool(async (query) => {
    const [belongs, nations, clubLeagues, leagues, reps] = await Promise.all([
      query(`select distinct on (id) id, name from (select (e ->> 'id')::int as id, e ->> 'name' as name
               from datacenter_player d, jsonb_array_elements(d.team_colors) e where e ->> 'kind' = 'belong') t
             where id between 1000 and 2999 or id between 40000 and 40999 order by id, name`),
      query("select name from datacenter_nation"),
      query(`select c.name, mode() within group (order by d.league_id) as league_id from datacenter_player d join datacenter_club c on c.id = d.club_id
             where d.league_id is not null group by c.name`),
      query(`select l.id, l.name, (select c.name from datacenter_player d join datacenter_club c on c.id = d.club_id
               where d.league_id = l.id group by c.name order by count(*) desc, c.name limit 1) as club
             from datacenter_league l order by l.name nulls last, l.id`),
      query(`select reputation as r from datacenter_player where reputation is not null group by 1
             order by avg((position_ovr ->> position)::int) desc nulls last`),
    ]);
    return detailOptions({
      belongs: belongs.rows as { id: number; name: string }[],
      nations: nations.rows.map((r) => r.name as string),
      clubLeagues: clubLeagues.rows.map((r) => ({ name: r.name as string, leagueId: r.league_id as number })),
      leagues: leagues.rows as { id: number; name: string | null; club: string | null }[],
      reputations: reps.rows.map((r) => r.r as string),
    });
  });
export type CardDetailMeta = Awaited<ReturnType<typeof cardDetailMeta>>;
