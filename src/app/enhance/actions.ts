"use server";

import { searchPlayers } from "@/lib/player/queries";
import { parseSearchParams } from "@/lib/player/search";

export interface CardHit { spid: number; name: string; className: string | null }

/** 시세로 채울 카드 찾기. 이름 검색 첫 페이지(30장). */
export async function findCards(q: string): Promise<CardHit[]> {
  const name = String(q ?? "").trim().slice(0, 40);
  if (!name) return [];
  const { rows } = await searchPlayers({ ...parseSearchParams({}), q: name });
  return rows.map((r) => ({ spid: r.spid, name: r.name, className: r.className }));
}
