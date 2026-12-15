"use server";

import { OVR_WEIGHTS, type OvrPosition } from "@/lib/ovr";
import { listRankerCards, searchPlayers } from "@/lib/player/queries";
import { parseSearchParams } from "@/lib/player/search";
import { facesOf, positionTraits, rankerSpidsAt, squadCards, type SquadCard } from "@/lib/squad/queries";
import { nexonPositions } from "@/lib/squad/squad";
import { colorRows } from "@/lib/teamcolor/queries";
import type { ColorRow } from "@/lib/teamcolor/real";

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

/** 고른 자리에 놓을 카드 한 장(능력치 포함). */
export async function cardOf(spid: number): Promise<SquadCard | null> {
  return isSpid(spid) ? ((await squadCards([spid])).get(spid) ?? null) : null;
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
