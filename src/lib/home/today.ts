import { cacheLife } from "next/cache";
import { sharedPool } from "@/db/pool";
import { cachedPrices } from "@/lib/price/actions";
import { createTopService, pgTopStore, type RankMode, type TopResult } from "@/lib/rank/top";
export { formationShare } from "@/lib/rank/top";
import { FULL_SAMPLE, GROUPS, groupOf, ovrAt, rankRows, SCORE, type GroupKey } from "@/lib/tier/tier";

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
    // 묶기(1,700줄)를 먼저 끝내고 고른 n장만 카드 정보와 잇는다. 묶은 뒤 datacenter_player의 큰 jsonb를 줄마다 읽지 않게.
    `with top as (
       select r.spid, sum(r.match_count)::int as games,
              (array_agg(r.position order by r.match_count desc, r.position))[1] as position
       from ranker_stat r
       where r.match_type = $1 and r.position <> 28
       group by r.spid
       order by games desc, r.spid limit $2)
     select t.spid, t.games, t.position, mp.name as pos, p.name, c.name as class_name, c.img as class_img, d.position_ovr
     from top t
     join meta_player p on p.spid = t.spid
     left join meta_class c on c.id = p.class_id
     join meta_position mp on mp.id = t.position
     left join datacenter_player d on d.spid = t.spid
     order by t.games desc, t.spid`,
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

/**
 * 포지션별 1위(선수 티어와 같은 점수, 20경기를 채운 카드만). 골키퍼는 점수 기준이 없어 뺀다.
 * 네 자리 줄만 한 번에 읽는다(티어 화면용 listRankerStats는 그룹 전체·팀컬러 집계까지 읽어 홈에는 무겁다).
 */
export async function bestByPosition(matchType: 50 | 52): Promise<BestAt[]> {
  const { rows } = await sharedPool().query(
    `select r.spid, p.name, r.position, mp.name as position_name, r.match_count as "matchCount", r.stats
     from ranker_stat r
     join meta_player p on p.spid = r.spid
     join meta_position mp on mp.id = r.position
     where r.match_type = $1 and mp.name = any($2) and r.match_count >= $3
     order by r.spid, r.position`,
    [matchType, BEST_POS, FULL_SAMPLE],
  );
  return BEST_POS.flatMap((pos) => {
    const at = rows.filter((r) => r.position_name === pos);
    const gk = at.length ? groupOf(at[0].position as number) : null;
    const r = gk && rankRows(at, gk)[0];
    return gk && r?.score != null ? [{ pos, group: gk, spid: r.spid, name: r.name, score: r.score, label: SCORE[gk]!.label }] : [];
  });
}
/**
 * '랭커들은 지금' 카드의 카드·포지션별 1위. 랭커 통계는 하루 한 번 바뀌므로 서버에 10분 캐시한다(방문마다 DB에 묻지 않게).
 * 실패는 던져서 캐시에 남기지 않는다. 부르는 쪽은 connection() 뒤에 불러 빌드 때 미리 그리지 않는다.
 */
export async function rankerToday(matchType: 50 | 52) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 3600 });
  const [cards, best] = await Promise.all([hotCards(matchType), bestByPosition(matchType)]);
  return { cards, best };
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
