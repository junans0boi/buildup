"use server";

import { sharedPool } from "@/db/pool";
import { createRankService, pgStore, type RankResult } from "./rank";
import { LIMIT_MESSAGE, overLimit } from "@/lib/ratelimit";

const g = globalThis as { __buildupRank?: ReturnType<typeof createRankService> };
const service = () => (g.__buildupRank ??= createRankService({ store: pgStore(sharedPool()), fetch: (url, init) => fetch(url, init), now: () => Date.now() }));

/** 구단주 한 명의 지금 공식경기 등급·순위·점수. wait면 화면이 잠시 뒤 다시 묻는다. */
export async function officialRankOf(nickname: string): Promise<RankResult> {
  if (await overLimit("rank")) return { ok: false, reason: LIMIT_MESSAGE };
  try {
    return await service().get(nickname);
  } catch {
    return { ok: false, reason: "공식 랭킹을 불러오지 못했어요." };
  }
}
