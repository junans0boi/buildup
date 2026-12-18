"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { authReady, currentMember, signIn, signOut } from "@/auth";
import { sharedPool } from "@/db/pool";
import { isAdmin, lastWrittenAt } from "@/lib/community/queries";
import { canModify, GAP_SECONDS, isReportReason, parseId, reportError, shouldAutoHide, validateComment, validateNickname, validatePost, waitSeconds, writerError } from "@/lib/community/rules";

export interface FormState {
  error?: string;
  done?: string;
  values?: Record<string, string>;
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const owner = async (table: "community_post" | "community_comment", id: number) =>
  ((await sharedPool().query(`select user_id from ${table} where id = $1`, [id])).rows[0]?.user_id as number | undefined) ?? null;

export async function login(fd: FormData) {
  if (!authReady) return;
  const back = str(fd, "back");
  await signIn("google", { redirectTo: back.startsWith("/") && !back.startsWith("//") ? back : "/community" });
}

export async function logout() {
  if (!authReady) return;
  await signOut({ redirectTo: "/community" });
}

export async function savePost(_: FormState, fd: FormData): Promise<FormState> {
  const values = { title: str(fd, "title"), body: str(fd, "body"), formation: str(fd, "formation"), spids: str(fd, "spids") };
  const member = await currentMember();
  const denied = writerError(member);
  if (denied) return { error: denied, values };
  const v = validatePost(values);
  if (!v.ok) return { error: v.error, values };
  const { title, body, formation, spids } = v.value;
  const id = parseId(fd.get("id"));
  const pool = sharedPool();
  if (id) {
    if (!canModify(member!.id, (await owner("community_post", id)) ?? -1)) return { error: "본인이 쓴 글만 고칠 수 있어요.", values };
    await pool.query("update community_post set title=$1, body=$2, formation=$3, spids=$4, updated_at=now() where id=$5 and user_id=$6", [title, body, formation, spids, id, member!.id]);
    revalidatePath("/community");
    revalidatePath(`/community/${id}`);
    redirect(`/community/${id}`);
  }
  const wait = waitSeconds(await lastWrittenAt("community_post", member!.id), new Date(), GAP_SECONDS.post);
  if (wait) return { error: `글은 ${GAP_SECONDS.post}초에 한 번 쓸 수 있어요. ${wait}초 뒤에 다시 해 주세요.`, values };
  const { rows } = await pool.query("insert into community_post (user_id, title, body, formation, spids) values ($1,$2,$3,$4,$5) returning id", [member!.id, title, body, formation, spids]);
  revalidatePath("/community");
  redirect(`/community/${rows[0].id}`);
}

export async function deletePost(fd: FormData) {
  const member = await currentMember();
  const id = parseId(fd.get("id"));
  if (!id || !canModify(member?.id, (await owner("community_post", id)) ?? -1)) return;
  await sharedPool().query("delete from community_post where id=$1 and user_id=$2", [id, member!.id]);
  revalidatePath("/community");
  redirect("/community");
}

export async function addComment(_: FormState, fd: FormData): Promise<FormState> {
  const values = { body: str(fd, "body") };
  const member = await currentMember();
  const denied = writerError(member);
  if (denied) return { error: denied, values };
  const postId = parseId(fd.get("postId"));
  if (!postId || (await owner("community_post", postId)) === null) return { error: "글을 찾을 수 없어요.", values };
  const v = validateComment(values.body);
  if (!v.ok) return { error: v.error, values };
  const wait = waitSeconds(await lastWrittenAt("community_comment", member!.id), new Date(), GAP_SECONDS.comment);
  if (wait) return { error: `댓글은 ${GAP_SECONDS.comment}초에 한 번 쓸 수 있어요. ${wait}초 뒤에 다시 해 주세요.`, values };
  await sharedPool().query("insert into community_comment (post_id, user_id, body) values ($1,$2,$3)", [postId, member!.id, v.value]);
  revalidatePath("/community"); // 목록의 댓글 수
  revalidatePath(`/community/${postId}`);
  return {};
}

export async function deleteComment(fd: FormData) {
  const member = await currentMember();
  const id = parseId(fd.get("id"));
  if (!id || !canModify(member?.id, (await owner("community_comment", id)) ?? -1)) return;
  await sharedPool().query("delete from community_comment where id=$1 and user_id=$2", [id, member!.id]);
  revalidatePath("/community");
  revalidatePath(`/community/${str(fd, "postId")}`);
}

/** 추천은 한 사람이 글마다 한 번. 다시 누르면 취소. 내 글에는 못 한다. */
export async function toggleLike(fd: FormData) {
  const member = await currentMember();
  const postId = parseId(fd.get("postId"));
  if (writerError(member) || !postId) return;
  const author = await owner("community_post", postId);
  if (author === null || author === member!.id) return;
  const pool = sharedPool();
  const added = await pool.query("insert into community_like (post_id, user_id) values ($1,$2) on conflict do nothing", [postId, member!.id]);
  if (added.rowCount === 0) await pool.query("delete from community_like where post_id=$1 and user_id=$2", [postId, member!.id]);
  revalidatePath("/community");
  revalidatePath(`/community/${postId}`);
}

export async function saveNickname(_: FormState, fd: FormData): Promise<FormState> {
  const values = { nickname: str(fd, "nickname") };
  const member = await currentMember();
  if (!member) return { error: "로그인이 필요해요.", values };
  const v = validateNickname(values.nickname);
  if (!v.ok) return { error: v.error, values };
  try {
    await sharedPool().query("update users set nickname=$1 where id=$2", [v.value, member.id]);
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { error: "이미 쓰는 닉네임이에요.", values };
    throw e;
  }
  revalidatePath("/", "layout");
  return {};
}

/** 탈퇴: 회원 줄을 지우면 글·댓글·추천·세션이 함께 지워진다(080_community.sql cascade). */
export async function deleteAccount() {
  const member = await currentMember();
  if (!member) return;
  await sharedPool().query("delete from users where id=$1", [member.id]);
  await signOut({ redirectTo: "/community" });
}

/** 신고 대상: 댓글 번호가 있으면 그 댓글, 없으면 글. 댓글은 그 글에 달린 것만. */
const target = (fd: FormData) => ({ postId: parseId(fd.get("postId")), commentId: parseId(fd.get("commentId")) });
const targetOwner = async (postId: number, commentId: number | null) =>
  ((await sharedPool().query(
    commentId ? "select user_id from community_comment where id = $2 and post_id = $1" : "select user_id from community_post where id = $1",
    commentId ? [postId, commentId] : [postId],
  )).rows[0]?.user_id as number | undefined) ?? null;
const SAME_TARGET = "post_id = $1 and comment_id is not distinct from $2";

/** 글·댓글 신고. 한 사람이 같은 대상에 한 번, 내 것은 못 하고, 처리 안 된 신고가 쌓이면 자동으로 숨긴다. */
export async function report(_: FormState, fd: FormData): Promise<FormState> {
  const member = await currentMember();
  const { postId, commentId } = target(fd);
  const reason = fd.get("reason");
  if (!postId) return { error: "글을 찾을 수 없어요." };
  const pool = sharedPool();
  const [ownerId, dup, last] = await Promise.all([
    targetOwner(postId, commentId),
    member ? pool.query(`select 1 from community_report where user_id = $3 and ${SAME_TARGET}`, [postId, commentId, member.id]) : null,
    member ? pool.query("select max(created_at) as at from community_report where user_id = $1", [member.id]) : null,
  ]);
  const denied = reportError(member, { ownerId, alreadyReported: (dup?.rowCount ?? 0) > 0, lastReportAt: last?.rows[0]?.at ?? null, now: new Date() });
  if (denied) return { error: denied };
  if (!isReportReason(reason)) return { error: "신고 사유를 골라 주세요." };
  const added = await pool.query(
    "insert into community_report (post_id, comment_id, user_id, reason) values ($1,$2,$3,$4) on conflict do nothing",
    [postId, commentId, member!.id, reason],
  );
  if (added.rowCount === 0) return { error: "이미 신고했어요. 운영자가 확인할게요." };
  const open = (await pool.query(`select count(*)::int as n from community_report where resolved_at is null and ${SAME_TARGET}`, [postId, commentId])).rows[0].n as number;
  if (shouldAutoHide(open)) {
    await pool.query(`update ${commentId ? "community_comment" : "community_post"} set hidden_at = coalesce(hidden_at, now()) where id = $1`, [commentId ?? postId]);
    revalidatePath("/community");
    revalidatePath(`/community/${postId}`);
  }
  return { done: "신고했어요. 운영자가 확인할게요." };
}

/** 운영자 처리: hide(숨김 확정), delete(지우기), dismiss(신고 기각, 숨김 풀기). 운영자가 아니면 아무것도 하지 않는다. */
export async function moderate(fd: FormData) {
  if (!(await isAdmin(await currentMember()))) return;
  const { postId, commentId } = target(fd);
  const op = str(fd, "op");
  if (!postId || !["hide", "delete", "dismiss"].includes(op)) return;
  const pool = sharedPool();
  const table = commentId ? "community_comment" : "community_post";
  const id = commentId ?? postId;
  if (op === "delete") await pool.query(`delete from ${table} where id = $1`, [id]);
  else {
    await pool.query(`update ${table} set hidden_at = ${op === "hide" ? "coalesce(hidden_at, now())" : "null"} where id = $1`, [id]);
    await pool.query(`update community_report set resolved_at = now() where resolved_at is null and ${SAME_TARGET}`, [postId, commentId]);
  }
  revalidatePath("/community");
  revalidatePath(`/community/${postId}`);
  revalidatePath("/community/admin");
}
