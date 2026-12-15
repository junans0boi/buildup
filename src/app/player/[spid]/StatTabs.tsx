"use client";

import { useState, type ReactNode } from "react";
import { PitchLines } from "@/components/PitchLines";
import s from "../player.module.css";

/** 모든 포지션 탭의 칸 하나. cls는 statTone 색, kind는 pos 색(fw·mf·df·gk). */
export interface PosCell { pos: string; ovr: number; up: string; title: string; cls: string; kind: string; best: boolean }

// 게임 화면 배치(x·y %, 위가 상대 골문). LF·RF는 게임 화면에 따로 없어 ST 양옆에 둔다.
const AT: Record<string, [number, number]> = {
  LF: [22, 7], ST: [50, 6], RF: [78, 7],
  LW: [15, 19], CF: [50, 19], RW: [85, 19],
  CAM: [50, 31],
  LM: [14, 43], CM: [50, 44], RM: [86, 43],
  CDM: [50, 56],
  LWB: [14, 66], CB: [50, 68], RWB: [86, 66],
  LB: [16, 79], SW: [50, 81], RB: [84, 79],
  GK: [50, 93],
};

/** [총 능력치] [포지션▼] [모든 포지션] 탭. 내용은 서버가 미리 그려 넘긴다. */
export function StatTabs({ all, positions, cells, initial }: { all: ReactNode; positions: { pos: string; ovr: number; body: ReactNode }[]; cells: PosCell[]; initial: string }) {
  const [mode, setMode] = useState<"all" | "pos" | "map">("all");
  const [pos, setPos] = useState(initial);
  const cur = positions.find((p) => p.pos === pos) ?? positions[0];
  const open = (p: string) => { setPos(p); setMode("pos"); };
  return (
    <>
      <div role="group" aria-label="능력치 보기" className={s.tabs}>
        <button type="button" aria-pressed={mode === "all"} onClick={() => setMode("all")}>총 능력치</button>
        {cur && (
          <select aria-label="포지션별 능력치(OVR 계산에 쓰는 능력치, 가중치 순)" data-on={mode === "pos"} value={cur.pos}
            onChange={(e) => open(e.target.value)} onClick={() => setMode("pos")} onKeyDown={() => setMode("pos")}>
            {positions.map((p) => <option key={p.pos} value={p.pos}>{p.pos} {p.ovr}</option>)}
          </select>
        )}
        <button type="button" aria-pressed={mode === "map"} onClick={() => setMode("map")}>모든 포지션</button>
      </div>
      {mode === "pos" && cur ? cur.body : mode === "map" ? (
        <div className={s.field}>
          <PitchLines stroke="rgba(242,245,247,.22)" className={s.lines} />
          <ul aria-label="포지션별 OVR, 위가 공격">
            {cells.filter((c) => AT[c.pos]).map((c) => {
              const inner = <><span style={{ color: `var(--${c.kind})` }}>{c.pos}</span><b className={c.cls} title={c.title}>{c.ovr}</b>{c.up && <small className={s.plus}>{c.up}</small>}</>;
              const can = positions.some((p) => p.pos === c.pos);
              return (
                <li key={c.pos} style={{ left: `${AT[c.pos][0]}%`, top: `${AT[c.pos][1]}%` }} className={c.best ? s.best : undefined}>
                  {can ? <button type="button" onClick={() => open(c.pos)} aria-label={`${c.pos} OVR ${c.ovr}, 능력치 보기`}>{inner}</button> : <div>{inner}</div>}
                </li>
              );
            })}
          </ul>
        </div>
      ) : all}
    </>
  );
}
