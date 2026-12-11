import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { currentMember } from "@/auth";
import { isAdmin, listReported } from "@/lib/community/queries";
import { AUTO_HIDE_REPORTS, isReportReason, REPORT_REASONS } from "@/lib/community/rules";
import { moderate } from "../actions";
import { fmtDate, nick } from "../parts";

export const metadata: Metadata = { title: "신고 관리 - 빌드업", robots: { index: false } };

export default function AdminPage() {
  return (
    <Suspense fallback={null}>
      <Admin />
    </Suspense>
  );
}

function Op({ r, op, label, warn }: { r: { postId: number; commentId: number | null }; op: string; label: string; warn?: boolean }) {
  return (
    <form action={moderate}>
      <input type="hidden" name="postId" value={r.postId} />
      {r.commentId && <input type="hidden" name="commentId" value={r.commentId} />}
      <input type="hidden" name="op" value={op} />
      <button className={`btn ghost ${warn ? "border-warn! text-warn" : ""}`}>{label}</button>
    </form>
  );
}

async function Admin() {
  await connection();
  // 운영자가 아니면 화면이 있다는 것도 알리지 않는다.
  if (!(await isAdmin(await currentMember()))) notFound();
  const rows = await listReported();
  return (
    <main className="max-w-page mx-auto px-5 pt-7 pb-14">
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">신고 관리</h1>
      <p className="mt-1.5 text-mute max-w-[48em]">처리 안 된 신고가 많은 순이에요. 신고가 {AUTO_HIDE_REPORTS}건 쌓이면 자동으로 숨겨져 있어요. 숨기기·기각하면 목록에서 빠지고, 지우면 되돌릴 수 없어요.</p>
      {rows.length === 0 ? (
        <p className="mt-6 box p-6">처리할 신고가 없어요.</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {rows.map((r) => (
            <li key={`${r.postId}-${r.commentId ?? 0}`} className="box p-5">
              <p className="text-[15px] text-mute">
                <b className="text-chalk">{r.commentId ? "댓글" : "글"}</b> · 신고 <b className="num text-warn">{r.reports}</b>건 ·{" "}
                {r.reasons.map((k) => (isReportReason(k) ? REPORT_REASONS[k] : k)).join(", ")} · 마지막 {fmtDate(r.lastAt)}
                {r.hidden && <b className="ml-2 text-warn">숨김 중</b>}
              </p>
              <p className="mt-1 text-[15px]">
                <Link href={`/community/${r.postId}${r.commentId ? "#comments" : ""}`} className="font-bold underline underline-offset-4 hover:text-amber">{r.title}</Link>
                {" "}· 쓴 사람 {nick(r.nickname)}
              </p>
              <p className="mt-2 whitespace-pre-line break-words line-clamp-4">{r.body}</p>
              <div className="mt-3 flex flex-wrap items-start gap-2">
                <Op r={r} op="hide" label="숨기기" />
                <Op r={r} op="dismiss" label="신고 기각(다시 보이기)" />
                <details>
                  <summary className="min-h-11 px-4 inline-flex items-center cursor-pointer font-bold text-warn">지우기…</summary>
                  <div className="mt-2"><Op r={r} op="delete" label={r.commentId ? "이 댓글 지우기" : "글과 댓글 모두 지우기"} warn /></div>
                </details>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
