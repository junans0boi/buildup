"use client";

import type { ReactNode } from "react";
import { DivisionIcon } from "@/components/DivisionIcon";
import { nowDivision } from "@/lib/rank/now";
import { useCurrentRank } from "./useCurrentRank";

/** 닉네임 옆 큰 엠블럼: 지금 등급. 받는 중이거나 모르면 역대 최고를 흐리게, 그것도 없으면 empty. */
export function NowDivision({ nickname, best, px, empty = null }: { nickname: string; best?: { division: number; matchType: number }; px: number; empty?: ReactNode }) {
  const now = nowDivision(useCurrentRank(nickname));
  if (now) return <DivisionIcon id={now.division} matchType={now.matchType} px={px} />;
  return best ? <DivisionIcon id={best.division} matchType={best.matchType} px={px} dim /> : empty;
}
