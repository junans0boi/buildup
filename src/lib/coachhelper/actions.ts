"use server";

import { sharedPool } from "@/db/pool";
import { createCoachService, pgStore, type CoachResult } from "./coachhelper";
import { POSITION_NO } from "./parse";
import { LIMIT_MESSAGE, overLimit } from "@/lib/ratelimit";

const g = globalThis as { __buildupCoach?: ReturnType<typeof createCoachService> };
const service = () => (g.__buildupCoach ??= createCoachService({ store: pgStore(sharedPool()), fetch: (url, init) => fetch(url, init), now: () => Date.now() }));

/** 자리(우리 이름 ST·CB 등) 결과와, spid가 있으면 그 선수 결과. 화면은 선수 값을 먼저 쓴다. */
export async function coachHelperOf(pos: string, spid: number): Promise<{ pos: CoachResult; player: CoachResult | null }> {
  const no = Object.hasOwn(POSITION_NO, pos) ? POSITION_NO[pos] : null;
  if (no === null) return { pos: { ok: false, reason: "넥슨 코치헬퍼를 불러오지 못했어요." }, player: null };
  if (await overLimit("coach")) return { pos: { ok: false, reason: LIMIT_MESSAGE }, player: null };
  try {
    const p = await service().get(0, no);
    const pl = Number.isInteger(spid) && spid > 0 ? await service().get(spid, no) : null;
    return { pos: p, player: pl };
  } catch {
    return { pos: { ok: false, reason: "넥슨 코치헬퍼를 불러오지 못했어요." }, player: null };
  }
}
