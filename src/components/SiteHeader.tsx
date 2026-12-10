import Link from "next/link";
import { Suspense } from "react";
import { AuthStatus } from "./AuthStatus";

// 화면이 만들어지는 대로 메뉴를 늘린다. mockups/squad.html의 메뉴가 최종 목표.
export function SiteHeader() {
  return (
    <header className="bg-navy text-white sticky top-0 z-40">
      <nav className="max-w-page mx-auto px-5 h-16 flex items-center gap-4" aria-label="주 메뉴">
        <Link href="/" className="flex items-baseline gap-2 shrink-0">
          <span className="font-num text-2xl font-bold tracking-wide">
            BUILD<span className="text-lime">UP</span>
          </span>
          <span className="hidden sm:inline text-[15px] text-white/60">빌드업</span>
        </Link>
        <Link href="/player" className="text-[15px] font-bold text-white/75 hover:text-white">선수 검색</Link>
        <Link href="/record" className="text-[15px] font-bold text-white/75 hover:text-white">전적 검색</Link>
        <Link href="/analysis" className="text-[15px] font-bold text-white/75 hover:text-white">플레이 분석</Link>
        <Link href="/tier" className="text-[15px] font-bold text-white/75 hover:text-white">선수 티어</Link>
        <Link href="/enhance" className="text-[15px] font-bold text-white/75 hover:text-white">육성 계산기</Link>
        <Link href="/shop" className="text-[15px] font-bold text-white/75 hover:text-white">현질 계산</Link>
        <Link href="/fun" className="text-[15px] font-bold text-white/75 hover:text-white">재미</Link>
        <Link href="/community" className="text-[15px] font-bold text-white/75 hover:text-white">커뮤니티</Link>
        <div className="ml-auto shrink-0">
          {/* 로그인 상태는 요청마다 쿠키를 읽어서 정적 껍데기와 따로 그린다 */}
          <Suspense fallback={null}><AuthStatus /></Suspense>
        </div>
      </nav>
    </header>
  );
}
