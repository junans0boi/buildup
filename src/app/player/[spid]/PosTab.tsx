"use client";

import { useState, type ReactNode } from "react";
import { PitchLines } from "@/components/PitchLines";
import s from "../player.module.css";

/** 경기장 칸 하나. cls는 statTone 색, kind는 pos 색(fw·mf·df·gk). */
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

/** 포지션 탭: 처음엔 모든 포지션 경기장, 칸을 누르면 그 포지션 OVR에 쓰는 능력치(가중치 순). 내용은 서버가 그려 넘긴다. */
export function PosTab({ cells, positions }: { cells: PosCell[]; positions: { pos: string; ovr: number; body: ReactNode }[] }) {
  const [pos, setPos] = useState<string | null>(null);
  const cur = positions.find((p) => p.pos === pos);
  if (cur)
    return (
      <>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn ghost min-h-[44px]" onClick={() => setPos(null)}>&larr; 모든 포지션</button>
          <p className="font-bold">{cur.pos} OVR <span className="num text-[20px]">{cur.ovr}</span> <span className="mute text-[14px] font-medium">계산에 쓰는 능력치, 가중치 큰 순</span></p>
        </div>
        {cur.body}
      </>
    );
  return (
    <div className={s.field}>
      <PitchLines stroke="rgba(242,245,247,.22)" className={s.lines} />
      <ul aria-label="포지션별 OVR, 위가 공격. 누르면 그 포지션 능력치">
        {cells.filter((c) => AT[c.pos]).map((c) => {
          const inner = <><span style={{ color: `var(--${c.kind})` }}>{c.pos}</span><b className={c.cls} title={c.title}>{c.ovr}</b>{c.up && <small className={s.plus}>{c.up}</small>}</>;
          const can = positions.some((p) => p.pos === c.pos);
          return (
            <li key={c.pos} style={{ left: `${AT[c.pos][0]}%`, top: `${AT[c.pos][1]}%` }} className={c.best ? s.best : undefined}>
              {can ? <button type="button" onClick={() => setPos(c.pos)} aria-label={`${c.pos} OVR ${c.ovr}, 능력치 보기`}>{inner}</button> : <div>{inner}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
