import Link from "next/link";
import { Suspense } from "react";
import { AuthStatus } from "./AuthStatus";
import { MenuDetails } from "./MenuDetails";

// 화면이 만들어지는 대로 메뉴를 늘린다. mockups/squad.html의 메뉴가 최종 목표.
// show: 그 너비부터 헤더에 바로 보인다. 나머지는 "더보기"에, 768px 미만은 모두 "메뉴"에 들어간다.
const MENU = [
  { href: "/player", label: "선수 검색", show: "md" },
  { href: "/squad", label: "스쿼드메이커", show: "md" },
  { href: "/record", label: "전적 검색", show: "md" },
  { href: "/analysis", label: "플레이 분석", show: "md" },
  { href: "/tier", label: "선수 티어", show: "lg" },
  { href: "/enhance", label: "육성 계산기", show: "lg" },
  { href: "/shop", label: "현질 계산", show: "more" },
  { href: "/fun", label: "재미", show: "more" },
  { href: "/community", label: "커뮤니티", show: "more" },
] as const;

const drop = "absolute right-0 top-full mt-2 w-52 bg-navy-2 py-2 shadow-lg text-[15px] font-bold";
const item = "block px-4 py-2.5 text-white/85 hover:bg-navy hover:text-white";

export function SiteHeader() {
  return (
    <header className="bg-navy text-white sticky top-0 z-40">
      <nav className="max-w-page mx-auto px-4 sm:px-5 h-16 flex items-center gap-3" aria-label="주 메뉴">
        <Link href="/" className="flex items-baseline gap-2 shrink-0">
          <span className="font-num text-2xl font-bold tracking-wide">
            BUILD<span className="text-lime">UP</span>
          </span>
          <span className="hidden sm:inline text-[15px] text-white/60">빌드업</span>
        </Link>
        <ul className="hidden md:flex items-center text-[15px] font-bold">
          {MENU.filter((m) => m.show !== "more").map((m) => (
            <li key={m.href} className={m.show === "lg" ? "hidden lg:block" : undefined}>
              <Link href={m.href} className="block px-2.5 py-5 text-white/75 hover:text-white whitespace-nowrap">{m.label}</Link>
            </li>
          ))}
          <li>
            <MenuDetails className="relative" summary="더보기" summaryClass="block px-2.5 py-5 text-white/75 hover:text-white whitespace-nowrap">
              <ul className={drop}>
                {MENU.filter((m) => m.show !== "md").map((m) => (
                  <li key={m.href} className={m.show === "lg" ? "lg:hidden" : undefined}>
                    <Link href={m.href} className={item}>{m.label}</Link>
                  </li>
                ))}
              </ul>
            </MenuDetails>
          </li>
        </ul>
        <div className="ml-auto shrink-0">
          {/* 로그인 상태는 요청마다 쿠키를 읽어서 정적 껍데기와 따로 그린다 */}
          <Suspense fallback={null}><AuthStatus /></Suspense>
        </div>
        <MenuDetails className="md:hidden relative shrink-0" summary="메뉴" summaryClass="h-11 px-4 inline-flex items-center border border-white/30 text-[15px] font-bold">
          <ul className={drop}>
            {MENU.map((m) => (
              <li key={m.href}><Link href={m.href} className={item}>{m.label}</Link></li>
            ))}
          </ul>
        </MenuDetails>
      </nav>
    </header>
  );
}
