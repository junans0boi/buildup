"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

type Items = readonly { href: string; label: string }[];

const inMenu = (path: string, href: string) => path === href || path.startsWith(href + "/");

// 메뉴별 마지막 주소(경로+쿼리). 다른 메뉴에 갔다 와도 보던 화면으로 돌아가게 한다.
// shortcut: 메모리라 새로고침하면 잊는다(새로고침은 라우터 캐시도 비우니 같이 맞춘다). 새로고침 뒤에도 필요하면 sessionStorage로 옮긴다.
const last = new Map<string, string>();

/** 헤더 메뉴. 지금 화면(하위 경로 포함)에 aria-current와 호박색 밑줄. 넘치면 가로로 밀어 본다. */
export function NavLinks({ items }: { items: Items }) {
  const path = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    const m = items.find((i) => inMenu(path, i.href));
    if (m) last.set(m.href, search ? `${path}?${search}` : path);
  }, [items, path, search]);
  return <NavList items={items} path={path} hrefOf={(href) => last.get(href) ?? href} />;
}

/** 경로 없이도 그릴 수 있는 몸통. 프리렌더 때는 Suspense fallback으로 path=null(표시 없음)을 쓴다. */
export function NavList({ items, path, hrefOf }: { items: Items; path: string | null; hrefOf?: (href: string) => string }) {
  return (
    <ul className="flex gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0 max-[760px]:order-3 max-[760px]:w-[calc(100%+32px)] max-[760px]:-mx-4 max-[760px]:px-1.5">
      {items.map((m) => {
        const on = path !== null && inMenu(path, m.href);
        return (
          <li key={m.href} className="shrink-0">
            <Link
              // 이미 그 메뉴 안이면 맨 화면으로(새로 검색), 아니면 마지막으로 보던 화면으로
              href={on || !hrefOf ? m.href : hrefOf(m.href)}
              aria-current={on ? "page" : undefined}
              className="relative flex items-center min-h-12 min-[761px]:min-h-15 px-3 lg:px-3.5 font-semibold whitespace-nowrap text-mute hover:text-chalk aria-[current=page]:text-chalk focus-visible:outline-offset-[-3px] aria-[current=page]:after:absolute aria-[current=page]:after:left-3 aria-[current=page]:after:right-3 aria-[current=page]:after:bottom-0 aria-[current=page]:after:h-[3px] aria-[current=page]:after:rounded-t-[3px] aria-[current=page]:after:bg-amber aria-[current=page]:after:shadow-[0_-4px_14px_rgba(255,178,63,.6)]"
            >
              {m.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
