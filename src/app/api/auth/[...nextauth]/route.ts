import { authReady, handlers } from "@/auth";

// 키가 없으면 로그인 주소는 없는 것처럼 둔다.
const off = () => new Response("로그인 준비 중", { status: 404 });
export const GET = authReady ? handlers.GET : off;
export const POST = authReady ? handlers.POST : off;
