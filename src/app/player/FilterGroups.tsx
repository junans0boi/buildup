"use client";

import { useState, type ReactNode } from "react";
import s from "./player.module.css";

/** [능력치] [포지션] [급여] [강화] 묶음. 누른 묶음만 펼친다. 접힌 묶음의 입력도 폼에 그대로 실려 간다(hidden). */
export function FilterGroups({ groups }: { groups: { label: string; on: boolean; body: ReactNode }[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div>
      <div role="group" aria-label="검색 조건 묶음" className={s.tabs}>
        {groups.map((g, i) => (
          <button key={g.label} type="button" aria-expanded={open === i} aria-controls={`fg-${i}`} data-on={open === i} onClick={() => setOpen(open === i ? null : i)}>
            {g.label}{g.on && <span className="text-amber" aria-label=" (켜짐)"> •</span>}
          </button>
        ))}
      </div>
      {groups.map((g, i) => <div key={g.label} id={`fg-${i}`} hidden={open !== i} className={`${s.row2} mt-3 max-w-xl`}>{g.body}</div>)}
    </div>
  );
}
