import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { currentMember } from "@/auth";
import { formationCounts, getPost } from "@/lib/community/queries";
import { canModify, parseId } from "@/lib/community/rules";
import { PostForm } from "../../Forms";

export const metadata: Metadata = { title: "글 고치기 - 빌드업" };

export default function EditPostPage({ params }: PageProps<"/community/[id]/edit">) {
  return (
    <main className="max-w-page mx-auto px-5 pt-7 pb-14">
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">글 고치기</h1>
      <Suspense fallback={<p className="mt-6 text-mute">불러오는 중이에요.</p>}>
        <Editor params={params} />
      </Suspense>
    </main>
  );
}

async function Editor({ params }: Pick<PageProps<"/community/[id]/edit">, "params">) {
  await connection();
  const id = parseId((await params).id);
  const member = await currentMember();
  const post = id ? await getPost(id, member?.id ?? null) : null;
  if (!post) notFound();
  if (!canModify(member?.id, post.userId)) return <p className="mt-6 text-lg font-bold" role="status">본인이 쓴 글만 고칠 수 있어요.</p>;
  const used = (await formationCounts()).map((c) => c.formation);
  return (
    <div className="mt-6 box p-5 sm:p-6 max-w-3xl">
      <PostForm draft={{ id: post.id, title: post.title, body: post.body, formation: post.formation ?? "", spids: post.spids.join(", ") }} formations={used} />
    </div>
  );
}
