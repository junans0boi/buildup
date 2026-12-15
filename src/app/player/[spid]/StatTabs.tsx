"use client";

import { useState, type ReactNode } from "react";
import s from "../player.module.css";

/** [총 능력치] [포지션▼] 탭. 내용은 서버가 미리 그려 넘긴다. */
export function StatTabs({ all, positions, initial }: { all: ReactNode; positions: { pos: string; ovr: number; body: ReactNode }[]; initial: string }) {
  const [mode, setMode] = useState<"all" | "pos">("all");
  const [pos, setPos] = useState(initial);
  const cur = positions.find((p) => p.pos === pos) ?? positions[0];
  return (
    <>
      <div role="group" aria-label="능력치 보기" className={s.tabs}>
        <button type="button" aria-pressed={mode === "all"} onClick={() => setMode("all")}>총 능력치</button>
        {cur && (
          <select aria-label="포지션별 능력치(OVR 계산에 쓰는 능력치, 가중치 순)" data-on={mode === "pos"} value={cur.pos}
            onChange={(e) => { setPos(e.target.value); setMode("pos"); }} onClick={() => setMode("pos")} onKeyDown={() => setMode("pos")}>
            {positions.map((p) => <option key={p.pos} value={p.pos}>{p.pos} {p.ovr}</option>)}
          </select>
        )}
      </div>
      {mode === "pos" && cur ? cur.body : all}
    </>
  );
}
