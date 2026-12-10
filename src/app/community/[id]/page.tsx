import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { currentMember } from "@/auth";
import { getPost, listComments, playerNames } from "@/lib/community/queries";
import { canModify, parseId } from "@/lib/community/rules";
import { deleteComment, deletePost } from "../actions";
import { CommentForm } from "../Forms";
import { AccountBox, fmtDate, LikeButton, nick } from "../parts";

export const metadata: Metadata = { title: "스쿼드 평가 - 빌드업" };

export default function PostPage({ params }: PageProps<"/community/[id]">) {
  return (
    <main className="max-w-page mx-auto px-5 pt-8 pb-16">
      <Link href="/community" className="text-[15px] font-bold underline underline-offset-4">← 커뮤니티 목록</Link>
      <Suspense fallback={<p className="mt-6 text-muted">글을 불러오는 중이에요.</p>}>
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
  const [comments, names] = await Promise.all([listComments(post.id), playerNames(post.spids)]);
  const mine = canModify(member?.id, post.userId);
  return (
    <div className="mt-6 grid lg:grid-cols-[minmax(0,1fr)_340px] gap-8 items-start">
      <div className="space-y-6">
        <article className="panel p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-[26px] leading-tight font-black">{post.title}</h1>
            {post.formation && <span className="num text-lg font-bold">{post.formation}</span>}
          </div>
          <p className="mt-1 text-[15px] text-muted">
            {nick(post.nickname)} · {fmtDate(post.createdAt)}{post.updatedAt && ` (고침 ${fmtDate(post.updatedAt)})`}
          </p>
          <p className="mt-4 whitespace-pre-line break-words">{post.body}</p>
          {post.spids.length > 0 && (
            <section className="mt-6 border-t border-line pt-4" aria-labelledby="sq-h">
              <h2 id="sq-h" className="font-bold">첨부한 선수 {post.spids.length}명</h2>
              <ul className="mt-2 grid sm:grid-cols-2 gap-x-6 gap-y-1">
                {post.spids.map((s) => (
                  <li key={s}><Link href={`/player/${s}`} className="underline underline-offset-4">{names.get(s) ?? `선수 ${s}`}</Link></li>
                ))}
              </ul>
            </section>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <LikeButton post={post} member={member} />
            {mine && (
              <>
                <Link href={`/community/${post.id}/edit`} className="btn-ghost">고치기</Link>
                <details>
                  <summary className="cursor-pointer font-semibold">지우기</summary>
                  <form action={deletePost} className="mt-2">
                    <input type="hidden" name="id" value={post.id} />
                    <button className="h-11 px-4 border-2 border-warn text-warn font-bold">글과 댓글 모두 지우기</button>
                  </form>
                </details>
              </>
            )}
          </div>
        </article>

        <section id="comments" className="panel p-6" aria-labelledby="cm-h">
          <h2 id="cm-h" className="panel-head text-xl">댓글 <span className="num">{comments.length}</span>개</h2>
          <ul className="mt-4 divide-y divide-line">
            {comments.map((c) => (
              <li key={c.id} className="py-3">
                <p className="text-[15px] text-muted">{nick(c.nickname)} · {fmtDate(c.createdAt)}</p>
                <p className="mt-1 whitespace-pre-line break-words">{c.body}</p>
                {canModify(member?.id, c.userId) && (
                  <form action={deleteComment} className="mt-1">
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="postId" value={post.id} />
                    <button className="text-[15px] font-semibold text-warn underline underline-offset-4">내 댓글 지우기</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {member?.nickname ? <CommentForm postId={post.id} /> : <p className="mt-4 text-muted">댓글은 로그인하고 닉네임을 정한 뒤 쓸 수 있어요.</p>}
        </section>
      </div>
      <AccountBox member={member} back={`/community/${post.id}`} />
    </div>
  );
}
