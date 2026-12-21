"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

type Tab = { id: string; label: ReactNode; body: ReactNode };

/** 전적·분석의 '자세히' 탭. 내용은 서버가 다 그려 두고 고른 것만 보인다(넥슨 요청 없음). 주소 #id(예: #fix)나 ?tab=id(예전 주소에서 넘어올 때)로도 연다. */
export function SectionTabs({ tabs, initial }: { tabs: Tab[]; initial: string }) {
  const [cur, setCur] = useState(initial);
  const bar = useRef<HTMLDivElement>(null);
  const ids = tabs.map((t) => t.id).join(",");
  useEffect(() => {
    const sync = () => {
      const id = location.hash.slice(1) || new URLSearchParams(location.search).get("tab") || "";
      if (!ids.split(",").includes(id)) return;
      setCur(id);
      requestAnimationFrame(() => bar.current?.scrollIntoView({ block: "start" }));
    };
    sync();
    addEventListener("hashchange", sync);
    return () => removeEventListener("hashchange", sync);
  }, [ids]);
  // 화살표로 탭 옮기기(WAI-ARIA 탭 패턴)
  const key = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const i = (tabs.findIndex((t) => t.id === cur) + step + tabs.length) % tabs.length;
    setCur(tabs[i].id);
    document.getElementById(`tab-${tabs[i].id}`)?.focus();
  };
  return (
    <>
      <div ref={bar} role="tablist" aria-label="자세히 보기" className="rc-stabs" onKeyDown={key}>
        {tabs.map((t) => (
          <button key={t.id} id={`tab-${t.id}`} type="button" role="tab" aria-selected={cur === t.id} aria-controls={`panel-${t.id}`} tabIndex={cur === t.id ? 0 : -1} onClick={() => setCur(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} hidden={cur !== t.id} className="mt-4">
          {t.body}
        </div>
      ))}
    </>
  );
}
