import { NextResponse, type NextRequest } from "next/server";
import { isAdminSession } from "@/lib/community/queries";
import { allow, ipOf } from "@/lib/ratelimit";

export async function proxy(req: NextRequest) {
  // 한 IP가 1분에 너무 많이 부르면(스크립트 연타) 앱까지 보내지 않는다
  if (!allow(ipOf(req.headers.get("x-forwarded-for")), "any"))
    return new NextResponse("요청이 너무 잦아요. 잠시 뒤 다시 해 주세요.", { status: 429, headers: { "Retry-After": "60", "Content-Type": "text/plain; charset=utf-8" } });

  // 운영자 화면은 운영자가 아니면 진짜 404 상태로 답한다.
  // 페이지 안의 notFound()는 Cache Components에서 껍데기를 먼저 보낸 뒤라 상태가 200으로 남는다(Next 문서 loading.md "Status codes").
  // 페이지와 서버 액션도 따로 운영자인지 다시 검사한다.
  if (req.nextUrl.pathname === "/community/admin") {
    const token = req.cookies.get("__Secure-authjs.session-token")?.value ?? req.cookies.get("authjs.session-token")?.value;
    if (!(await isAdminSession(token))) return NextResponse.rewrite(new URL("/_not-found-admin", req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"] };
