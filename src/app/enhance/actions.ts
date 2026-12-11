"use server";

import { searchPlayers } from "@/lib/player/queries";
import { parseSearchParams } from "@/lib/player/search";
import { squadCards } from "@/lib/squad/queries";

/** pos·ovr은 데이터센터에서 모은 카드만 있다(대표 포지션, 1강 OVR). */
export interface CardHit { spid: number; name: string; className: string | null; classImg: string | null; pos: string | null; ovr: number | null }

/** 시세로 채울 카드 찾기. 이름 검색 첫 페이지(30장). */
export async function findCards(q: string): Promise<CardHit[]> {
  const name = String(q ?? "").trim().slice(0, 40);
  if (!name) return [];
  const { rows } = await searchPlayers({ ...parseSearchParams({}), q: name });
  const cards = await squadCards(rows.map((r) => r.spid));
  return rows.map((r) => {
    const a = cards.get(r.spid)?.ability;
    const pos = a?.position ?? null;
    return { spid: r.spid, name: r.name, className: r.className, classImg: r.classImg, pos, ovr: pos ? a?.positionOvr[pos] ?? null : null };
  });
}
