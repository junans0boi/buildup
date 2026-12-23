"use server";

import { OVR_WEIGHTS, type OvrPosition } from "@/lib/ovr";
import { listRankerCards, searchPlayers } from "@/lib/player/queries";
import { parseSearchParams } from "@/lib/player/search";
import { facesOf, positionTraits, rankerSpidsAt, squadCards, type SquadCard } from "@/lib/squad/queries";
import { nexonPositions, type Placed } from "@/lib/squad/squad";
import { createPool } from "@/db/pool";
import { DailyLimitError } from "@/lib/nexon/client";
import { MATCH_COUNTS, NicknameNotFoundError, createRecordApi } from "@/lib/nexon/record";
import { nexon } from "@/lib/nexon/server";
import { matchSquad } from "@/lib/record/lineup";
import { MATCH_TYPES } from "@/lib/record/stats";
import { colorRows } from "@/lib/teamcolor/queries";
import type { ColorRow } from "@/lib/teamcolor/real";
import { LIMIT_MESSAGE, overLimit } from "@/lib/ratelimit";

const isPos = (v: unknown): v is OvrPosition => typeof v === "string" && Object.hasOwn(OVR_WEIGHTS, v);
const isSpid = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0 && (v as number) < 1e10;

/** 선수 고르기 목록. 검색어가 있으면 이름 검색, 없으면 그 자리 랭커 카드(pos가 빈 값이면 후보용: 자리 상관없이 랭커 카드). 능력치를 모은 카드만. */
export async function pickCandidates(pos: string, q: string): Promise<SquadCard[]> {
  if (pos !== "" && !isPos(pos)) return [];
  const name = String(q ?? "").trim().slice(0, 40);
  const spids = name ? (await searchPlayers({ ...parseSearchParams({}), q: name })).rows.map((r) => r.spid)
    : isPos(pos) ? await rankerSpidsAt(nexonPositions(pos)) : (await listRankerCards(40)).map((r) => r.spid);
  return [...(await squadCards(spids)).values()].filter((c) => c.ability);
}

/** 서버가 모르는 카드들(후보·되살린 스쿼드)을 한 번에. 서버 액션은 하나씩 차례로 돌아서 카드마다 부르면 느리다. */
export async function cardsOf(spids: number[]): Promise<SquadCard[]> {
  const ok = Array.isArray(spids) ? [...new Set(spids.filter(isSpid))].slice(0, 40) : [];
  return [...(await squadCards(ok)).values()];
}

export async function cardFaces(spid: number) {
  return isSpid(spid) ? facesOf(spid) : [];
}

/** mode: pub = 공식경기(50), mgr = 감독모드(52). */
export async function rankerTraits(pos: string, mode: string) {
  return isPos(pos) && (mode === "pub" || mode === "mgr") ? positionTraits(nexonPositions(pos), mode === "pub" ? 50 : 52) : { total: 0, traits: [] };
}

/** 선발이 가진 팀컬러의 효과 표(강화 팀컬러는 늘 함께). */
export async function teamColorRows(ids: number[]): Promise<ColorRow[]> {
  const ok = Array.isArray(ids) ? ids.filter((v) => Number.isInteger(v) && v > 0 && v < 1e9).slice(0, 300) : [];
  return [...(await colorRows(ok)).values()];
}

export type LastMatch =
  | { ok: true; date: string; /** 경기에서 쓴 포메이션(줄 구분). formation과 다르면 가장 비슷한 것으로 바꿨다. */ played: string; formation: string; players: (Placed | null)[]; bench: Placed[]; cards: Record<number, SquadCard> }
  | { ok: false; error: string };

/**
 * 닉네임의 가장 최근 경기 선발·후보(PLAN 18단계). 최근 경기 목록 1번(전적과 같은 20판 캐시) + 상세는 완주한 경기를 찾을 때까지 최대 3번.
 * 배치는 전적의 "스쿼드메이커에서 열기"(squadLink)와 같다.
 */
export async function lastMatchSquad(nickname: string, type: number): Promise<LastMatch> {
  const nick = String(nickname ?? "").trim();
  if (!nick || nick.length > 30) return { ok: false, error: "닉네임을 넣어 주세요." };
  if (type !== 50 && type !== 52) return { ok: false, error: "경기 종류를 다시 골라 주세요." };
  const label = MATCH_TYPES.find((t) => t.id === type)!.label;
  if (await overLimit("nexon")) return { ok: false, error: LIMIT_MESSAGE };
  const pool = createPool();
  try {
    const api = createRecordApi(nexon(), pool);
    const ouid = await api.findOuid(nick);
    const ids = await api.recentMatchIds(ouid, type, MATCH_COUNTS[0]);
    if (!ids.length) return { ok: false, error: `최근 ${label} 기록이 없어요. 경기 기록은 2시간쯤 늦게 반영돼요.` };
    const names = new Map<number, string>((await pool.query("select id, name from meta_position")).rows.map((r) => [r.id, r.name]));
    for (const id of ids.slice(0, 3)) {
      const m = await api.matchDetail(id);
      const me = m.sides.find((s) => s.ouid === ouid);
      // 몰수 등 끝까지 하지 않은 경기는 선수 기록이 비어 건너뛴다
      const got = me && me.endType === 0 ? matchSquad(me.players, (p) => names.get(p) ?? "") : null;
      if (!got) continue;
      if (!got.squad) return { ok: false, error: "마지막 경기 포메이션을 알 수 없어 불러올 수 없어요." };
      const bench = got.bench.slice(0, 7);
      const cards = await squadCards([...got.squad.players.flatMap((p) => (p ? [p.spid] : [])), ...bench.map((p) => p.spid)]);
      return { ok: true, date: m.date, played: got.formation ?? got.squad.formation, formation: got.squad.formation, players: got.squad.players, bench, cards: Object.fromEntries(cards) };
    }
    return { ok: false, error: `최근 ${label} 경기가 끝까지 진행되지 않아 선발을 알 수 없어요. 한 판 더 한 뒤 2시간쯤 지나 다시 불러와 주세요.` };
  } catch (e) {
    if (e instanceof NicknameNotFoundError) return { ok: false, error: "닉네임을 찾을 수 없어요. 고쳐서 다시 불러와 주세요." };
    if (e instanceof DailyLimitError) return { ok: false, error: "오늘 조회할 수 있는 횟수를 모두 썼어요. 내일 다시 이용해 주세요." };
    return { ok: false, error: "경기 기록을 불러오지 못했어요. 잠시 뒤 다시 해 주세요." };
  } finally {
    await pool.end();
  }
}
