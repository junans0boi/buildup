"use client";

import { useState } from "react";
import type { Shot } from "@/lib/nexon/record";
import { SHOT, SHOT_TYPES } from "@/lib/record/stats";
import { ShotKey, ShotPitch } from "./ShotPitch";

const FILTERS: { key: string; label: string }[] = [
  { key: "all", label: "전체" },
  ...Object.entries(SHOT_TYPES).map(([k, label]) => ({ key: k, label })),
  { key: "etc", label: "그 밖의 슛" },
];
const known = new Set(Object.keys(SHOT_TYPES).map(Number));

/** 최근 경기 전체 슛 지도. 슛 종류로 거른다. */
export function ShotMap({ shots }: { shots: Shot[] }) {
  const [filter, setFilter] = useState("all");
  const list = shots.filter((s) => filter === "all" || (filter === "etc" ? !known.has(s.type) : s.type === Number(filter)));
  const goals = list.filter((s) => s.result === SHOT.goal).length;

  return (
    <div className="grid lg:grid-cols-[1.3fr_1fr] gap-6 lg:gap-8 items-start">
      <div>
        <div role="group" aria-label="슛 종류" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" className="chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}
            </button>
          ))}
        </div>
        <ShotPitch shots={list} label="하프 피치 슛 지도. 위쪽이 상대 골대예요." className="mt-4 max-w-[640px]" />
        <ShotKey />
      </div>
      <div className="lg:pt-14">
        <p className="font-num text-[40px] leading-tight font-extrabold" aria-live="polite">슛 {list.length}개, 골 <span className="text-amber">{goals}</span>개</p>
        <p className="text-mute">
          {list.length > 0 ? `슛 10개를 차면 ${((goals / list.length) * 10).toFixed(1)}개가 골이 됐어요.` : "이 종류의 슛은 아직 없어요."}
        </p>
      </div>
    </div>
  );
}
