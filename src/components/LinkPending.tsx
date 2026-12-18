"use client";

import { useLinkStatus } from "next/link";

/** <Link> 안에 넣으면 누른 뒤 서버가 새 화면을 줄 때까지 버튼을 "조회 중"으로 덮는다(globals.css .link-pending). */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="link-pending" role="status">조회 중</span> : null;
}
