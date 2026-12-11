import Link from "next/link";
import { connection } from "next/server";
import { authReady, currentMember } from "@/auth";
import { logout } from "@/app/community/actions";

/** 헤더 오른쪽 로그인 상태. 이메일은 보여 주지 않는다. */
export async function AuthStatus() {
  if (!authReady) return <span className="text-[15px] text-mute">로그인 준비 중</span>;
  await connection(); // 세션 확인(Auth.js)이 난수를 쓰므로 요청 때만 그린다.
  const member = await currentMember();
  if (!member) return <Link href="/community" className="inline-flex items-center min-h-11 px-3.5 border border-rule rounded-lg font-semibold hover:border-chalk">로그인</Link>;
  return (
    <form action={logout} className="flex items-center gap-3 text-[15px]">
      <Link href="/community" className="font-bold text-chalk max-w-24 sm:max-w-none truncate">{member.nickname ?? "닉네임 정하기"}</Link>
      <button className="min-h-11 text-mute hover:text-chalk underline underline-offset-4">로그아웃</button>
    </form>
  );
}
