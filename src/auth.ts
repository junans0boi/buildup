import NextAuth from "next-auth";
import type { Adapter } from "next-auth/adapters";
import Google from "next-auth/providers/google";
import PostgresAdapter from "@auth/pg-adapter";
import { sharedPool } from "@/db/pool";

/** 구글 키와 AUTH_SECRET이 모두 있어야 로그인을 켠다. 없으면 사이트는 그대로 뜨고 로그인만 "준비 중". */
// 공개 피드백 기간에는 로그인을 끈다(커뮤니티 쓰기·구단 등록도 같이 멈춤). 다시 켜려면 false로
const LOGIN_OFF = true;
export const authReady = !LOGIN_OFF && Boolean(process.env.AUTH_SECRET && process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const base = PostgresAdapter(sharedPool());
  const adapter: Adapter = {
    ...base,
    // 구글 접근 토큰은 쓰지 않으므로 저장하지 않는다(개인정보 최소).
    linkAccount: (a) => base.linkAccount!({ userId: a.userId, type: a.type, provider: a.provider, providerAccountId: a.providerAccountId }),
  };
  return {
    adapter,
    session: { strategy: "database" },
    // Vercel 밖(로컬 등)에서는 Host 헤더를 믿어야 콜백 주소를 만든다.
    // shortcut: Host 헤더를 그대로 믿는다. 운영 배포 땐 AUTH_URL을 실제 도메인으로 고정한다.
    trustHost: true,
    providers: [
      Google({
        authorization: { params: { scope: "openid email" } },
        // 이름·사진은 받지 않는다. 표시 이름은 빌드업 닉네임을 쓴다.
        // 구글이 확인하지 않은 이메일은 받지 않는다(운영자 판정이 이메일로 하므로)
        profile: (p) => ({ id: p.sub, email: p.email_verified === true ? p.email : null, name: null, image: null }),
      }),
    ],
    callbacks: {
      // 브라우저로 나가는 세션에는 번호와 닉네임만 담는다(이메일 제외).
      session: ({ session, user }) => ({
        expires: session.expires,
        user: { id: user.id, nickname: (user as { nickname?: string | null }).nickname ?? null },
      }) as unknown as typeof session,
    },
  };
});

export interface Member {
  id: number;
  nickname: string | null;
}

/** 지금 로그인한 사람. 로그인이 꺼져 있거나 안 했으면 null. */
export async function currentMember(): Promise<Member | null> {
  if (!authReady) return null;
  const s = (await auth()) as { user?: { id?: string | number; nickname?: string | null } } | null;
  const id = Number(s?.user?.id);
  return id > 0 ? { id, nickname: s?.user?.nickname ?? null } : null;
}
