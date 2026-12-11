import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { currentMember } from "@/auth";
import { getPost, isAdmin, listComments, playerNames } from "@/lib/community/queries";
import { canModify, parseId } from "@/lib/community/rules";
import { deleteComment, deletePost } from "../actions";
import { CommentForm, ReportForm } from "../Forms";
import { AccountBox, fmtDate, LikeButton, nick } from "../parts";

export const metadata: Metadata = { title: "스쿼드 평가 - 빌드업" };

export default function PostPage({ params }: PageProps<"/community/[id]">) {
  return (
    <main className="max-w-page mx-auto px-5 pt-7 pb-14">
      <Link href="/community" className="inline-flex items-center min-h-11 text-[15px] font-semibold text-mute hover:text-chalk">← 커뮤니티 목록</Link>
      <Suspense fallback={<p className="mt-6 text-mute">글을 불러오는 중이에요.</p>}>
        <Post params={params} />
      </Suspense>
    </main>
  );
}

async function Post({ params }: Pick<PageProps<"/community/[id]">, "params">) {
  await connection();
  const id = parseId((await params).id);
  const member = await currentMember();
  const post = id ? await getPost(id, member?.id ?? null) : null;
  if (!post) notFound();
  const [comments, names, admin] = await Promise.all([listComments(post.id), playerNames(post.spids), isAdmin(member)]);
  const mine = canModify(member?.id, post.userId);
  const canReport = (ownerId: number) => Boolean(member?.nickname) && !canModify(member?.id, ownerId);
  if (post.hidden && !admin)
    return (
      <div className="mt-4 box p-6">
        <h1 className="text-xl font-extrabold">숨긴 글이에요</h1>
        <p className="mt-2">신고가 쌓였거나 게시판 규칙에 맞지 않아 운영자가 숨겼어요. 기준은 <Link href="/policy#rules" className="text-amber underline underline-offset-4">게시판 규칙</Link>에 적었어요.</p>
      </div>
    );
  return (
    <div className="mt-4 grid lg:grid-cols-[minmax(0,1fr)_340px] gap-8 items-start">
      <div className="space-y-6">
        <article className="box p-5 sm:p-6">
          {post.hidden && <p className="mb-4 p-3 rounded-md bg-warn/10 border-l-4 border-warn font-bold">숨긴 글이에요. 운영자에게만 보여요.</p>}
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-[26px] leading-tight font-extrabold tracking-tight">{post.title}</h1>
            {post.formation && <span className="num text-[22px] text-amber">{post.formation}</span>}
          </div>
          <p className="mt-1 text-[15px] text-mute">
            {nick(post.nickname)} · {fmtDate(post.createdAt)}{post.updatedAt && ` (고침 ${fmtDate(post.updatedAt)})`}
          </p>
          <p className="mt-4 whitespace-pre-line break-words">{post.body}</p>
          {post.spids.length > 0 && (
            <section className="mt-6 border-t border-rule pt-4" aria-labelledby="sq-h">
              <h2 id="sq-h" className="font-bold">첨부한 선수 {post.spids.length}명</h2>
              <ul className="mt-2 grid sm:grid-cols-2 gap-x-6 gap-y-1">
                {post.spids.map((s) => (
                  <li key={s}><Link href={`/player/${s}`} className="inline-flex items-center min-h-11 underline underline-offset-4 hover:text-amber">{names.get(s) ?? `선수 ${s}`}</Link></li>
                ))}
              </ul>
            </section>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <LikeButton post={post} member={member} />
            {mine && (
              <>
                <Link href={`/community/${post.id}/edit`} className="btn ghost">고치기</Link>
                <details>
                  <summary className="cursor-pointer min-h-11 inline-flex items-center px-2 font-semibold text-warn">지우기</summary>
                  <form action={deletePost} className="mt-2">
                    <input type="hidden" name="id" value={post.id} />
                    <button className="btn border-warn! text-warn">글과 댓글 모두 지우기</button>
                  </form>
                </details>
              </>
            )}
            {canReport(post.userId) && <div className="ml-auto"><ReportForm postId={post.id} /></div>}
          </div>
        </article>

        <section id="comments" className="box p-5 sm:p-6" aria-labelledby="cm-h">
          <h2 id="cm-h" className="text-[19px] font-bold">댓글 <span className="num">{comments.length}</span>개</h2>
          <ul className="mt-4 divide-y divide-rule">
            {comments.map((c) => (
              <li key={c.id} className="py-3">
                <p className="text-[15px] text-mute">{nick(c.nickname)} · {fmtDate(c.createdAt)}</p>
                {c.hidden && !admin ? (
                  <p className="mt-1 text-mute">신고가 쌓였거나 규칙에 맞지 않아 숨긴 댓글이에요.</p>
                ) : (
                  <p className="mt-1 whitespace-pre-line break-words">{c.hidden && <b className="text-warn">[숨김] </b>}{c.body}</p>
                )}
                {canModify(member?.id, c.userId) && (
                  <form action={deleteComment} className="mt-1">
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="postId" value={post.id} />
                    <button className="min-h-11 text-[15px] font-semibold text-warn underline underline-offset-4">내 댓글 지우기</button>
                  </form>
                )}
                {canReport(c.userId) && !c.hidden && <div className="mt-1"><ReportForm postId={post.id} commentId={c.id} /></div>}
              </li>
            ))}
          </ul>
          {member?.nickname ? <CommentForm postId={post.id} /> : <p className="mt-4 text-mute">댓글은 로그인하고 닉네임을 정한 뒤 쓸 수 있어요.</p>}
        </section>
      </div>
      <AccountBox member={member} back={`/community/${post.id}`} />
    </div>
  );
}
