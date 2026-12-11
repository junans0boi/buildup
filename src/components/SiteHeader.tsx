import Link from "next/link";
import { Suspense } from "react";
import { AuthStatus } from "./AuthStatus";
import { NavLinks, NavList } from "./NavLinks";

// 메뉴 항목은 그대로. 넘치면 가로로 밀어 보고, 760px 이하에서는 로고 아래 한 줄로 내려간다(final.html).
const MENU = [
  { href: "/player", label: "선수 검색" },
  { href: "/squad", label: "스쿼드메이커" },
  { href: "/record", label: "전적 검색" },
  { href: "/analysis", label: "플레이 분석" },
  { href: "/tier", label: "선수 티어" },
  { href: "/enhance", label: "육성 계산기" },
  { href: "/shop", label: "현질 계산" },
  { href: "/fun", label: "재미" },
  { href: "/community", label: "커뮤니티" },
] as const;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 bg-night/95 backdrop-blur-sm border-b border-rule">
      <nav className="max-w-page mx-auto px-4 sm:px-5 min-h-15 flex items-center gap-x-5 max-[760px]:flex-wrap max-[760px]:gap-x-3 max-[760px]:pt-2" aria-label="주 메뉴">
        <Link href="/" className="flex items-center gap-2.5 shrink-0 min-h-11" aria-label="빌드업 홈">
          <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
            <rect x="3" y="2" width="24" height="15" rx="3" fill="#1D2A3B" />
            <g fill="#FFB23F"><circle cx="9" cy="7" r="2" /><circle cx="15" cy="7" r="2" /><circle cx="21" cy="7" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="15" cy="12" r="2" /><circle cx="21" cy="12" r="2" /></g>
            <path d="M14 17h2l2 11h-6z" fill="#3A4A61" />
          </svg>
          <span>
            <b className="font-num font-extrabold text-2xl tracking-[.04em] leading-none">BUILDUP</b>{" "}
            <small className="text-[13px] text-mute font-semibold">빌드업</small>
          </span>
        </Link>
        {/* usePathname은 요청 때 값이라, 정적 껍데기에는 표시 없는 메뉴를 먼저 그린다 */}
        <Suspense fallback={<NavList items={MENU} path={null} />}><NavLinks items={MENU} /></Suspense>
        <div className="ml-auto shrink-0">
          {/* 로그인 상태는 요청마다 쿠키를 읽어서 정적 껍데기와 따로 그린다 */}
          <Suspense fallback={null}><AuthStatus /></Suspense>
        </div>
      </nav>
    </header>
  );
}
