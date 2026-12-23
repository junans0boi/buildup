"use server";

import { revalidatePath } from "next/cache";
import { currentMember } from "@/auth";
import { sharedPool } from "@/db/pool";
import { buildSummary } from "@/lib/home/build";
import { freeSort, MAX_CLUBS, REFRESH_GAP_MS } from "@/lib/home/club";
import { listClubs } from "@/lib/home/queries";
import { DailyLimitError } from "@/lib/nexon/client";
import { createRecordApi, NicknameNotFoundError } from "@/lib/nexon/record";
import { nexon } from "@/lib/nexon/server";
import { validNickname } from "@/lib/rank/rank";
import { LIMIT_MESSAGE, overLimit } from "@/lib/ratelimit";

export interface ClubState { error?: string; done?: string }

const fail = (e: unknown): ClubState => {
  if (e instanceof NicknameNotFoundError) return { error: "그 구단주명을 찾을 수 없어요. 게임 안 이름과 똑같이 넣어 주세요." };
  if (e instanceof DailyLimitError) return { error: "오늘 넥슨에 물을 수 있는 횟수를 다 썼어요. 내일 다시 해 주세요." };
  console.error("내 구단 요약 실패", e);
  return { error: "넥슨에서 기록을 받지 못했어요. 잠시 뒤 다시 해 주세요." };
};

const done = () => {
  revalidatePath("/");
  revalidatePath("/clubs");
};

/** 구단 등록: 구단주명 → ouid(Open API 1회, 30일 캐시), 그다음 요약을 한 번 만든다. 본인 인증은 하지 않는다. */
export async function addClub(_: ClubState, fd: FormData): Promise<ClubState> {
  const member = await currentMember();
  if (!member) return { error: "로그인이 필요해요." };
  const nickname = String(fd.get("nickname") ?? "").trim();
  if (!validNickname(nickname)) return { error: "구단주명을 넣어 주세요." };
  const clubs = await listClubs(member.id);
  const sort = freeSort(clubs.map((c) => c.sort), MAX_CLUBS);
  if (sort === null) return { error: `구단은 ${MAX_CLUBS}개까지 등록할 수 있어요.` };
  if (await overLimit("nexon")) return { error: LIMIT_MESSAGE };
  let ouid: string;
  try {
    ouid = await createRecordApi(nexon(), sharedPool()).findOuid(nickname);
  } catch (e) {
    return fail(e);
  }
  if (clubs.some((c) => c.ouid === ouid)) return { error: "이미 등록한 구단이에요." };
  const { rows } = await sharedPool().query(
    "insert into user_fc_account (user_id, nickname, ouid, sort) values ($1, $2, $3, $4) on conflict do nothing returning id",
    [member.id, nickname, ouid, sort],
  );
  if (!rows[0]) return { error: "방금 다른 창에서 바뀌었어요. 새로고침해 주세요." };
  try {
    await sharedPool().query("update user_fc_account set summary = $1, summary_at = now() where id = $2", [JSON.stringify(await buildSummary(nickname, ouid)), rows[0].id]);
  } catch (e) {
    done();
    return { ...fail(e), done: `${nickname} 구단을 등록했어요. 기록은 홈에서 '새로 받기'로 다시 받아 주세요.` };
  }
  done();
  return { done: `${nickname} 구단을 등록했어요.` };
}

export async function removeClub(fd: FormData) {
  const member = await currentMember();
  const id = Number(fd.get("id"));
  if (!member || !Number.isInteger(id)) return;
  await sharedPool().query("delete from user_fc_account where id = $1 and user_id = $2", [id, member.id]);
  done();
}

/** '새로 받기': 본인 구단만, 마지막으로 받은 지 5분이 지났을 때만 다시 만든다. */
export async function refreshClub(id: number): Promise<ClubState> {
  const member = await currentMember();
  if (!member) return { error: "로그인이 필요해요." };
  const club = (await listClubs(member.id)).find((c) => c.id === id);
  if (!club) return { error: "등록한 구단이 아니에요." };
  if (club.summaryAt && Date.now() - new Date(club.summaryAt).getTime() < REFRESH_GAP_MS) return { done: "방금 받은 기록이에요." };
  if (await overLimit("nexon")) return { error: LIMIT_MESSAGE };
  try {
    const summary = await buildSummary(club.nickname, club.ouid);
    await sharedPool().query("update user_fc_account set summary = $1, summary_at = now() where id = $2 and user_id = $3", [JSON.stringify(summary), id, member.id]);
  } catch (e) {
    return fail(e);
  }
  done();
  return { done: "새로 받았어요." };
}
