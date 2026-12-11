import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { currentMember } from "@/auth";
import { Term } from "@/components/Term";
import { formationCounts, listPosts, PAGE } from "@/lib/community/queries";
import { parseFormation } from "@/lib/community/rules";
import { AccountBox, fmtDate, LikeButton, nick } from "./parts";

export const metadata: Metadata = { title: "커뮤니티 - 빌드업" };

export default function CommunityPage({ searchParams }: PageProps<"/community">) {
  return (
    <main className="max-w-page mx-auto px-5 pt-7 pb-14">
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">커뮤니티</h1>
      <p className="mt-1.5 text-mute max-w-[40em]">내 스쿼드를 올리면 다른 구단주가 평가해 줘요. 읽기는 누구나, 쓰기는 로그인 뒤에 할 수 있어요.</p>
      <ol className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[15px] font-semibold" aria-label="지금 할 일">
        <li className="text-pos-mf">1. 스쿼드 짜기 <span className="sr-only">(끝)</span></li>
        <li aria-current="step" className="text-amber">2. 게시판에 공유하기</li>
        <li className="text-mute">3. 평가 받고 고치기</li>
      </ol>
      <div className="mt-7">
        <Suspense fallback={<p className="text-mute">글을 불러오는 중이에요.</p>}>
          <Board searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Board({ searchParams }: Pick<PageProps<"/community">, "searchParams">) {
  await connection();
  const raw = (await searchParams).f;
  const parsed = parseFormation(typeof raw === "string" ? raw : "");
  const formation = parsed.ok ? parsed.value : null;
  const [member, counts] = await Promise.all([currentMember(), formationCounts()]);
  const posts = await listPosts(member?.id ?? null, formation);
  const top = counts[0];
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-8 items-start">
      <section aria-label="스쿼드 평가 게시판">
        <p className="text-lg font-bold">
          {top ? <>지금까지 <span className="num">{top.formation}</span> 스쿼드가 가장 많이 올라왔어요({top.count}개).</> : "아직 올라온 스쿼드가 없어요. 첫 글을 올려 보세요."}
        </p>
        <form className="mt-4 flex flex-wrap items-center gap-3" role="search">
          <label htmlFor="ff" className="font-semibold"><Term name="포메이션" /></label>
          <select id="ff" name="f" defaultValue={formation ?? ""} className="min-h-11 px-3 rounded-lg border border-[#33445C] bg-stand2 text-base font-semibold num">
            <option value="">전체</option>
            {counts.map((c) => <option key={c.formation} value={c.formation}>{c.formation} ({c.count})</option>)}
          </select>
          <button className="btn ghost">보기</button>
          <p className="text-[15px] text-mute" aria-live="polite">{posts.length}개{posts.length === PAGE && ` (최근 ${PAGE}개까지)`}</p>
        </form>
        <ul className="mt-4 space-y-4">
          {posts.map((p) => (
            <li key={p.id} className="box p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-bold"><Link href={`/community/${p.id}`} className="hover:text-amber">{p.title}</Link></h2>
                {p.formation && <span className="num text-[19px] text-amber">{p.formation}</span>}
              </div>
              <p className="mt-1 text-[15px] text-mute">{nick(p.nickname)} · {fmtDate(p.createdAt)}{p.spids.length > 0 && ` · 선수 ${p.spids.length}명 첨부`}</p>
              <p className="mt-2 line-clamp-3 whitespace-pre-line">{p.body}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <LikeButton post={p} member={member} />
                <Link href={`/community/${p.id}#comments`} className="inline-flex items-center min-h-11 text-[15px] text-mute underline underline-offset-4 hover:text-chalk">댓글 <span className="num">{p.comments}</span>개</Link>
              </div>
            </li>
          ))}
        </ul>
        {posts.length === 0 && formation && <p className="mt-4 text-mute">{formation} 스쿼드는 아직 없어요.</p>}
      </section>
      <AccountBox member={member} back="/community" />
    </div>
  );
}
