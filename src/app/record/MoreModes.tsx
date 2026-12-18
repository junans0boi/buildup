"use client";

import { useRef, type ReactNode } from "react";

/** 경기 종류 탭의 '다른 경기 ▾'. 안의 탭(SwitchLink)을 누르면 닫는다. 골라진 탭이 안에 있으면 CSS(:has)로 칸이 켜진다. */
export function MoreModes({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details ref={ref} className="rc-more-modes" onClick={(e) => { if ((e.target as HTMLElement).closest("a") && ref.current) ref.current.open = false; }}>
      <summary>{label}</summary>
      <div>{children}</div>
    </details>
  );
}
