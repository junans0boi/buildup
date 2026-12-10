"use client";

import { useEffect, useState } from "react";

const TABS = [
  { id: "enhance", label: "강화 계산기" },
  { id: "fee", label: "수수료 계산기" },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** 강화·수수료 탭. 주소 끝 #fee로 바로 열 수 있다. 안 보이는 탭도 지우지 않아 입력값이 남는다. */
export function EnhanceTabs({ enhance, fee }: { enhance: React.ReactNode; fee: React.ReactNode }) {
  const [tab, setTab] = useState<TabId>("enhance");
  useEffect(() => {
    // 주소 해시(#fee)를 따른다. 같은 페이지 안에서 #fee 링크를 눌러도 바뀌게 hashchange도 듣는다.
    const sync = () => setTab(location.hash === "#fee" ? "fee" : "enhance");
    sync();
    addEventListener("hashchange", sync);
    return () => removeEventListener("hashchange", sync);
  }, []);
  const pick = (id: TabId) => {
    setTab(id);
    history.replaceState(null, "", id === "fee" ? "#fee" : location.pathname + location.search);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = TABS[(TABS.findIndex((t) => t.id === tab) + 1) % TABS.length].id;
    pick(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  return (
    <>
      <div className="band">
        <div role="tablist" aria-label="육성 계산기 종류" className="max-w-page mx-auto px-5 flex gap-1 overflow-x-auto" onKeyDown={onKey}>
          {TABS.map((t) => (
            <button key={t.id} id={`tab-${t.id}`} role="tab" type="button" className="tab min-h-[44px] whitespace-nowrap"
              aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} onClick={() => pick(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <main className="max-w-page mx-auto px-5 pt-8 pb-16">
        <div id="panel-enhance" role="tabpanel" aria-labelledby="tab-enhance" hidden={tab !== "enhance"} className="space-y-8">{enhance}</div>
        <div id="panel-fee" role="tabpanel" aria-labelledby="tab-fee" hidden={tab !== "fee"} className="space-y-8">{fee}</div>
      </main>
    </>
  );
}
