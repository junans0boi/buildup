"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, startTransition, use, useOptimistic, type MouseEvent, type ReactNode } from "react";

// 같은 화면에서 경기 종류·판 수만 바꾸는 버튼. 누르면 탭은 그 순간 바뀌고, 서버가 새 화면을 줄 때까지 내용(SwitchBody)을 흐리게 하고 "… 조회 중"을 띄운다.
// Next 16 문서 guides/interactive-apps의 useOptimistic + startTransition(router.push) 방식.
type State = { current: string; pending: string | null };
const Ctx = createContext<{ state: State; go: (key: string, label: string, href: string) => void } | null>(null);

/** current: 지금 주소가 고른 탭의 키. 탭(SwitchLink)과 내용(SwitchBody)을 모두 감싼다. */
export function SwitchArea({ current, children }: { current: string; children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useOptimistic<State>({ current, pending: null });
  const go = (key: string, label: string, href: string) =>
    startTransition(() => {
      setState({ current: key, pending: label });
      router.push(href, { scroll: false });
    });
  return <Ctx value={{ state, go }}>{children}</Ctx>;
}

/** 탭 하나. 골라져 있으면 aria-current="page"와 on 클래스. 새 탭·창으로 여는 클릭은 그대로 둔다. */
export function SwitchLink({ k, href, pendingLabel, on = "", off = on, title, children }: { k: string; href: string; pendingLabel: string; on?: string; off?: string; title?: string; children: ReactNode }) {
  const ctx = use(Ctx)!;
  const sel = ctx.state.current === k;
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (!sel) ctx.go(k, pendingLabel, href);
  };
  return (
    <Link href={href} onClick={click} title={title} className={sel ? on : off} aria-current={sel ? "page" : undefined}>
      {children}
    </Link>
  );
}

/** 탭이 바꾸는 내용 자리. 받는 동안 흐리게 하고 위에 조회 중 표시. */
export function SwitchBody({ children }: { children: ReactNode }) {
  const pending = use(Ctx)!.state.pending;
  return (
    <div className="switch-body" data-pending={pending ? "" : undefined} aria-busy={!!pending}>
      {pending && <p className="switch-note" role="status">{pending}</p>}
      {children}
    </div>
  );
}
