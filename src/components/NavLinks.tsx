"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Items = readonly { href: string; label: string }[];

/** 헤더 메뉴. 지금 화면(하위 경로 포함)에 aria-current와 호박색 밑줄. 넘치면 가로로 밀어 본다. */
export function NavLinks({ items }: { items: Items }) {
  return <NavList items={items} path={usePathname()} />;
}

/** 경로 없이도 그릴 수 있는 몸통. 프리렌더 때는 Suspense fallback으로 path=null(표시 없음)을 쓴다. */
export function NavList({ items, path }: { items: Items; path: string | null }) {
  return (
    <ul className="flex gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0 max-[760px]:order-3 max-[760px]:w-[calc(100%+32px)] max-[760px]:-mx-4 max-[760px]:px-1.5">
      {items.map((m) => {
        const on = path !== null && (path === m.href || path.startsWith(m.href + "/"));
        return (
          <li key={m.href} className="shrink-0">
            <Link
              href={m.href}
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
