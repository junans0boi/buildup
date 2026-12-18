import { sharedPool } from "@/db/pool";
import { cachedPrices } from "@/lib/price/actions";
import { createTopService, pgTopStore, type RankMode, type TopResult } from "@/lib/rank/top";
export { formationShare } from "@/lib/rank/top";
import { listRankerStats } from "@/lib/tier/queries";
import { GROUPS, groupOf, ovrAt, rankRows, SCORE, type GroupKey } from "@/lib/tier/tier";

// 홈 '오늘의 FC온라인'과 '소식'에 쓰는 값. 넥슨 요청은 랭킹 첫 쪽(모드마다 1시간에 1번)뿐이고 나머지는 DB만 읽는다.

const g = globalThis as { __buildupTop?: ReturnType<typeof createTopService> };
const topService = () => (g.__buildupTop ??= createTopService({ store: pgTopStore(sharedPool()), fetch: (url, init) => fetch(url, init), now: () => Date.now() }));

/** 랭킹 첫 쪽. 다른 요청(시세·등급)과 차례를 나눠 쓰므로 차례가 오길 잠깐씩 기다린다(최대 약 8초). */
export async function rankTop(mode: RankMode): Promise<TopResult> {
  for (let i = 0; ; i++) {
    const r = await topService().get(mode).catch((): TopResult => ({ ok: false }));
    if (r.ok || !r.wait || i >= 3) return r;
    await new Promise((res) => setTimeout(res, 2000));
  }
}

export interface HotCard { spid: number; name: string; className: string | null; classImg: string | null; pos: string; group: GroupKey | null; ovr: number | null; games: number; price: number | null }

/**
 * 랭커 기록이 가장 많이 쌓인 카드 n장. shortcut: ranker_stat에는 사용률이 없어(선수·포지션별 최근 최대 20경기 평균만)
 * 포지션별 기록 경기 수를 더한 값으로 줄을 세운다(스쿼드메이커 rankerSpidsAt과 같은 기준). 랭커 경기 집계가 생기면 사용률로 바꾼다.
 */
export async function hotCards(matchType: 50 | 52, n = 5): Promise<HotCard[]> {
  const { rows } = await sharedPool().query(
    `select r.spid, p.name, c.name as class_name, c.img as class_img, d.position_ovr,
            sum(r.match_count)::int as games,
            (array_agg(r.position order by r.match_count desc, r.position))[1] as position,
            (array_agg(mp.name order by r.match_count desc, r.position))[1] as pos
     from ranker_stat r
     join meta_player p on p.spid = r.spid
     left join meta_class c on c.id = p.class_id
     join meta_position mp on mp.id = r.position
     left join datacenter_player d on d.spid = r.spid
     where r.match_type = $1 and r.position <> 28
     group by r.spid, p.name, c.name, c.img, d.position_ovr
     order by games desc, r.spid limit $2`,
    [matchType, n],
  );
  const prices = await cachedPrices(rows.map((r) => [r.spid as number, 1]));
  return rows.map((r) => {
    const p = prices[`${r.spid}.1`];
    return {
      spid: r.spid, name: r.name, className: r.class_name, classImg: r.class_img, pos: r.pos, group: groupOf(r.position),
      ovr: ovrAt(r.position_ovr, r.pos), games: r.games, price: p && p.price !== null ? p.price : null,
    };
  });
}

const BEST_POS = ["ST", "CAM", "CDM", "CB"];
export interface BestAt { pos: string; group: GroupKey; spid: number; name: string; score: number; label: string }

/** 포지션별 1위(선수 티어와 같은 점수, 20경기를 채운 카드만). 골키퍼는 점수 기준이 없어 뺀다. */
export async function bestByPosition(matchType: 50 | 52): Promise<BestAt[]> {
  const groups: GroupKey[] = ["fw", "mf", "df"];
  const ranked = await Promise.all(groups.map(async (gk) => ({ gk, rows: rankRows((await listRankerStats(gk, null, matchType)).rows, gk).filter((r) => !r.few) })));
  return BEST_POS.flatMap((pos) => {
    for (const { gk, rows } of ranked) {
      const r = rows.find((x) => x.positionName === pos);
      if (r?.score != null) return [{ pos, group: gk, spid: r.spid, name: r.name, score: r.score, label: SCORE[gk]!.label }];
    }
    return [];
  });
}
export const groupLabel = (gk: GroupKey) => GROUPS[gk].label;

export interface HotPost { id: number; title: string; formation: string | null; comments: number; likes: number }

/** 최근 30일 글 중 추천·댓글이 많은 4개. */
export async function hotPosts(): Promise<HotPost[]> {
  const { rows } = await sharedPool().query(
    `select id, title, formation, comments, likes from (
       select p.id, p.title, p.formation, p.created_at,
              (select count(*)::int from community_comment c where c.post_id = p.id and c.hidden_at is null) as comments,
              (select count(*)::int from community_like l where l.post_id = p.id) as likes
       from community_post p
       where p.hidden_at is null and p.created_at > now() - interval '30 days'
     ) t
     order by likes * 2 + comments desc, created_at desc limit 4`,
  );
  return rows;
}
