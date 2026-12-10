"use client";

import { useRef, type ReactNode } from "react";

/**
 * JS 없이도 열고 닫히는 <details> 메뉴. JS가 있으면 두 가지만 더한다:
 * 링크를 누르면 닫고(헤더는 레이아웃이라 화면을 옮겨도 열린 채 남는다), Esc를 누르면 닫고 메뉴 버튼으로 포커스를 돌린다.
 */
export function MenuDetails({ className, summary, summaryClass, children }: { className?: string; summary: ReactNode; summaryClass: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = (focus: boolean) => {
    if (!ref.current?.open) return;
    ref.current.open = false;
    if (focus) ref.current.querySelector("summary")?.focus();
  };
  return (
    <details
      ref={ref}
      className={className}
      onClick={(e) => (e.target as Element).closest("a") && close(false)}
      onKeyDown={(e) => e.key === "Escape" && close(true)}
    >
      <summary className={`list-none [&::-webkit-details-marker]:hidden cursor-pointer ${summaryClass}`}>{summary}</summary>
      {children}
    </details>
  );
}
