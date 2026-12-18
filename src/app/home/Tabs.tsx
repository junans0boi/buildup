"use client";

import { useId, useState, type ReactNode } from "react";
import s from "../home.module.css";

/** 카드 안 탭. 패널 내용은 서버에서 모두 그려 두고 고른 것만 보인다. */
export function Tabs({ tabs, label }: { tabs: { label: ReactNode; panel: ReactNode }[]; label: string }) {
  const [on, setOn] = useState(0);
  const id = useId();
  return (
    <>
      <div className={s.tabs} role="tablist" aria-label={label}>
        {tabs.map((t, i) => (
          <button key={i} type="button" role="tab" id={`${id}-t${i}`} aria-controls={`${id}-p${i}`} aria-selected={on === i} tabIndex={on === i ? 0 : -1}
            onClick={() => setOn(i)}
            onKeyDown={(e) => {
              const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
              if (!d) return;
              const n = (on + d + tabs.length) % tabs.length;
              setOn(n);
              document.getElementById(`${id}-t${n}`)?.focus();
            }}>
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t, i) => (
        <div key={i} role="tabpanel" id={`${id}-p${i}`} aria-labelledby={`${id}-t${i}`} hidden={on !== i}>{t.panel}</div>
      ))}
    </>
  );
}
