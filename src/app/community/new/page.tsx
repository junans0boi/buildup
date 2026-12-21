import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { currentMember } from "@/auth";
import { formationCounts } from "@/lib/community/queries";
import { parseFormation, parseSpids, writerError } from "@/lib/community/rules";
import { PostForm } from "../Forms";
import { AccountBox } from "../parts";

export const metadata: Metadata = { title: "스쿼드 공유하기 - 빌드업" };

const COMMON = ["4-2-3-1", "4-3-3", "4-4-2", "4-1-2-3", "3-4-3", "5-3-2"];

export default function NewPostPage({ searchParams }: PageProps<"/community/new">) {
  return (
    <main className="max-w-page mx-auto px-5 pt-7 pb-14">
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">스쿼드 공유하기</h1>
      <Suspense fallback={<p className="mt-6 text-mute">불러오는 중이에요.</p>}>
        <Editor searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Editor({ searchParams }: Pick<PageProps<"/community/new">, "searchParams">) {
  await connection();
  const member = await currentMember();
  const sp = await searchParams;
  // 전적·분석 '지금 쓰는 스쿼드'의 "커뮤니티에 공유"가 ?f=포메이션&spids=번호들 로 채워 보낸다. 틀린 값은 버린다.
  const f = parseFormation(sp.f), s = parseSpids(sp.spids);
  const denied = writerError(member);
  if (denied) {
    const back = `/community/new?${new URLSearchParams({ f: f.ok ? f.value ?? "" : "", spids: s.ok ? s.value.join(",") : "" })}`;
    return (
      <div className="mt-6 grid lg:grid-cols-[minmax(0,1fr)_340px] gap-8 items-start">
        <p className="text-lg font-bold" role="status">{denied}</p>
        <AccountBox member={member} back={back} />
      </div>
    );
  }
  const used = (await formationCounts()).map((c) => c.formation);
  return (
    <div className="mt-6 box p-5 sm:p-6 max-w-3xl">
      <PostForm
        draft={{ title: "", body: "", formation: f.ok ? f.value ?? "" : "", spids: s.ok ? s.value.join(", ") : "" }}
        formations={[...new Set([...used, ...COMMON])]}
      />
    </div>
  );
}
