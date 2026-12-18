import { sharedPool } from "@/db/pool";
import type { ClubSummary } from "./club";

export interface Club { id: number; nickname: string; ouid: string; sort: number; summary: ClubSummary | null; summaryAt: Date | null }

/** 그 사람이 등록한 구단(탭 순서대로). */
export async function listClubs(userId: number): Promise<Club[]> {
  const { rows } = await sharedPool().query(
    `select id, nickname, ouid, sort, summary, summary_at as "summaryAt" from user_fc_account where user_id = $1 order by sort`,
    [userId],
  );
  return rows;
}

