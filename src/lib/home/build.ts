import { sharedPool } from "@/db/pool";
import { diagnose, formationOf, MIN_GAMES, teamMetrics, weaknessText } from "@/lib/analysis/diagnose";
import { squadHistory } from "@/lib/analysis/history";
import { createRecordApi } from "@/lib/nexon/record";
import { nexon } from "@/lib/nexon/server";
import { cachedPrices } from "@/lib/price/actions";
import { officialRankOf } from "@/lib/rank/actions";
import type { RankResult } from "@/lib/rank/rank";
import { squadBoard } from "@/lib/record/board";
import { pickSides } from "@/lib/record/stats";
import { squadCards } from "@/lib/squad/queries";
import { colorIdsOf } from "@/lib/teamcolor/active";
import { colorRows } from "@/lib/teamcolor/queries";
import { clubRank, FORM_GAMES, recentForm, type ClubSquad, type ClubSummary } from "./club";

// 요약 하나를 만든다. 넥슨 요청은 전적 화면과 같은 함수·캐시를 지나간다.
// - Open API: 최고 등급 1회(1시간 캐시), 경기 목록 1회(5분 캐시), 경기 상세는 캐시에 없는 경기만(30일 캐시, 최대 20회).
// - 데이터센터: 지금 등급 검색 1회(official_rank 1시간 캐시, 1만 위 밖이면 프로필 2회 더). 시세는 묻지 않고 오늘 캐시만 쓴다.

const RANK_TRIES = 8;
const RANK_GAP_MS = 2500;

/** 지금 등급. 차례를 기다려야 하면 잠깐씩 다시 묻는다(전적 화면 useCurrentRank와 같은 간격, 최대 20초). 끝내 못 받으면 null. */
async function rankOf(nickname: string): Promise<RankResult | null> {
  for (let i = 0; i < RANK_TRIES; i++) {
    const r = await officialRankOf(nickname);
    if (r.ok) return r;
    if (!r.wait) return null;
    await new Promise((res) => setTimeout(res, RANK_GAP_MS));
  }
  return null;
}

export async function buildSummary(nickname: string, ouid: string): Promise<ClubSummary> {
  const pool = sharedPool();
  const api = createRecordApi(nexon(), pool);
  const [divisions, ids, rank] = await Promise.all([api.maxDivisions(ouid), api.recentMatchIds(ouid, 50, FORM_GAMES), rankOf(nickname)]);
  const details = await Promise.all(ids.map((id) => api.matchDetail(id)));
  const played = details.flatMap((m) => pickSides(m, ouid) ?? []);

  let squad: ClubSquad | null = null;
  const now = squadHistory(played)[0];
  if (now) {
    const [cards, pos] = await Promise.all([squadCards(now.starters.map((s) => s.spId)), pool.query("select id, name from meta_position")]);
    const board = squadBoard(now.starters, new Map(pos.rows.map((r) => [r.id as number, r.name as string])), cards, await colorRows(colorIdsOf(cards.values())));
    const prices = Object.values(await cachedPrices(now.starters.map((s) => [s.spId, s.grade])));
    const known = prices.flatMap((p) => (p.price !== null ? [p.price] : []));
    squad = {
      formation: formationOf(now.starters),
      avgOvr: board.avg === null ? null : Math.round(board.avg * 10) / 10,
      pay: board.pay,
      value: known.length ? known.reduce((a, b) => a + b, 0) : null,
      priced: known.length,
      total: now.starters.length,
    };
  }
  const real = played.filter((p) => p.me.endType === 0 && p.opp.endType === 0);
  const w = real.length >= MIN_GAMES ? diagnose(teamMetrics(played)).weak[0] : undefined;
  const t = w && weaknessText(w);
  return {
    rank: clubRank(rank?.ok ? rank : null, divisions),
    form: recentForm(played),
    squad,
    weak: t ? { headline: t.headline, tip: t.tip } : null,
  };
}
