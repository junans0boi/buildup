import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { authReady, currentMember } from "@/auth";
import { MAX_CLUBS } from "@/lib/home/club";
import { listClubs } from "@/lib/home/queries";
import { login } from "../community/actions";
import { removeClub } from "./actions";
import { AddClub } from "./AddClub";

export const metadata: Metadata = { title: "내 구단 - 빌드업" };

export default function ClubsPage() {
  return (
    <main className="max-w-page mx-auto px-5 pt-7 pb-14">
      <h1 className="text-2xl font-extrabold">내 구단</h1>
      <p className="mt-2 mute">FC온라인 구단주명을 {MAX_CLUBS}개까지 등록하면 홈에서 지금 등급, 최근 20경기, 지금 쓰는 스쿼드를 바로 봐요.</p>
      <Suspense fallback={<p className="mt-6 mute">불러오는 중…</p>}>
        <Body />
      </Suspense>
    </main>
  );
}

async function Body() {
  await connection();
  const member = await currentMember();
  if (!member)
    return authReady ? (
      <form action={login} className="mt-6">
        <input type="hidden" name="back" value="/clubs" />
        <button className="btn pri">구글로 로그인</button>
      </form>
    ) : <p className="mt-6 mute">로그인은 준비 중이에요.</p>;
  const clubs = await listClubs(member.id);
  return (
    <>
      {clubs.length > 0 && (
        <ul className="mt-6 max-w-lg divide-y divide-rule border-y border-rule">
          {clubs.map((c, i) => (
            <li key={c.id} className="flex items-center gap-3 min-h-14">
              <span className="font-bold flex-1 min-w-0 truncate">{c.nickname}{i > 0 && <small className="ml-2 mute">부계정</small>}</span>
              <Link href={`/record/${encodeURIComponent(c.nickname)}`} className="text-[15px] mute hover:text-chalk min-h-11 inline-flex items-center">전적</Link>
              <form action={removeClub}>
                <input type="hidden" name="id" value={c.id} />
                <button className="btn ghost" aria-label={`${c.nickname} 등록 지우기`}>지우기</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {clubs.length < MAX_CLUBS ? <AddClub /> : <p className="mt-4 mute">{MAX_CLUBS}개를 모두 등록했어요. 바꾸려면 하나를 지워 주세요.</p>}
      <p className="mt-8"><Link href="/" className="text-amber underline underline-offset-4">홈으로</Link></p>
    </>
  );
}
