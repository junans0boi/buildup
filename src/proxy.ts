import { NextResponse, type NextRequest } from "next/server";
import { isAdminSession } from "@/lib/community/queries";

// 운영자 화면은 운영자가 아니면 진짜 404 상태로 답한다.
// 페이지 안의 notFound()는 Cache Components에서 껍데기를 먼저 보낸 뒤라 상태가 200으로 남는다(Next 문서 loading.md "Status codes").
// 페이지와 서버 액션도 따로 운영자인지 다시 검사한다.
export async function proxy(req: NextRequest) {
  const token = req.cookies.get("__Secure-authjs.session-token")?.value ?? req.cookies.get("authjs.session-token")?.value;
  if (await isAdminSession(token)) return NextResponse.next();
  return NextResponse.rewrite(new URL("/_not-found-admin", req.url));
}

export const config = { matcher: ["/community/admin"] };
