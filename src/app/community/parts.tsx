import Link from "next/link";
import { authReady, type Member } from "@/auth";
import type { PostRow } from "@/lib/community/queries";
import { deleteAccount, login, logout, toggleLike } from "./actions";
import { NicknameForm } from "./Forms";

export const fmtDate = (d: Date) => d.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
export const nick = (n: string | null) => n ?? "닉네임 없음";

/** 추천 버튼. 로그인하고 닉네임이 있고 남의 글일 때만 누를 수 있다. */
export function LikeButton({ post, member }: { post: PostRow; member: Member | null }) {
  const label = <>추천 <span className="num">{post.likes}</span></>;
  if (!member?.nickname || member.id === post.userId)
    return <span className="h-11 px-4 inline-flex items-center border-2 border-line font-semibold text-muted">{label}</span>;
  return (
    <form action={toggleLike}>
      <input type="hidden" name="postId" value={post.id} />
      <button aria-pressed={post.liked} className={`h-11 px-4 border-2 font-semibold ${post.liked ? "bg-lime text-navy border-lime" : "border-line"}`}>
        {label}
        <span className="sr-only">{post.liked ? "(누름, 다시 누르면 취소)" : ""}</span>
      </button>
    </form>
  );
}

/** 오른쪽 안내 상자: 로그인 상태에 따라 로그인·닉네임 정하기·글쓰기를 보여 준다. */
export function AccountBox({ member, back }: { member: Member | null; back: string }) {
  return (
    <aside className="panel border-t-4 border-t-lime p-6 lg:sticky lg:top-20" aria-label="로그인과 글쓰기">
      {!member ? (
        <>
          <h2 className="text-xl font-extrabold">글쓰기와 평가는 로그인이 필요해요</h2>
          <p className="mt-2">로그인하면 내 스쿼드를 올리고, 다른 스쿼드에 추천과 댓글을 달 수 있어요. 둘러보는 것은 로그인 없이 돼요.</p>
          {authReady ? (
            <form action={login} className="mt-4">
              <input type="hidden" name="back" value={back} />
              <button className="btn-go">구글로 로그인</button>
            </form>
          ) : (
            <>
              <p className="mt-2 text-[15px] text-muted">로그인은 준비 중이에요. 곧 구글 계정으로 로그인할 수 있어요.</p>
              <button disabled className="mt-4 h-12 px-6 bg-bg text-muted font-bold border-2 border-line">로그인 준비 중</button>
            </>
          )}
          <p className="mt-4 text-[15px] text-muted">
            무엇을 저장하는지는 <Link href="/policy#member" className="underline underline-offset-4">데이터 이용 정책</Link>에 적었어요.
          </p>
        </>
      ) : !member.nickname ? (
        <>
          <h2 className="text-xl font-extrabold">닉네임을 정해 주세요</h2>
          <p className="mt-2">글과 댓글에는 구글 이름이나 이메일이 아니라 이 닉네임만 보여요.</p>
          <NicknameForm />
          <AccountActions />
        </>
      ) : (
        <>
          <h2 className="text-xl font-extrabold">{member.nickname} 구단주님</h2>
          <p className="mt-2">내 스쿼드를 올리고 평가를 받아 보세요.</p>
          <Link href="/community/new" className="mt-4 btn-go">스쿼드 공유하기</Link>
          <AccountActions />
        </>
      )}
    </aside>
  );
}

function AccountActions() {
  return (
    <div className="mt-6 pt-5 border-t border-line space-y-3">
      <form action={logout}>
        <button className="btn-ghost">로그아웃</button>
      </form>
      <details>
        <summary className="cursor-pointer font-semibold text-[15px]">회원 탈퇴</summary>
        <p className="mt-2 text-[15px]">탈퇴하면 닉네임, 내가 쓴 글·댓글·추천이 바로 모두 지워지고 되돌릴 수 없어요.</p>
        <form action={deleteAccount} className="mt-2">
          <button className="h-11 px-4 border-2 border-warn text-warn font-bold">탈퇴하고 모두 지우기</button>
        </form>
      </details>
    </div>
  );
}
