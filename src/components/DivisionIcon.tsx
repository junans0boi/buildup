"use client";

import { useState } from "react";
import { divisionIcon, divisionName } from "@/lib/record/division";

/** 넥슨 공식 등급 엠블럼(src/lib/record/division.ts). 이미지를 못 불러오면 등급 이름 글자로 대신한다. dim은 지금 등급 대신 흐리게 보이는 역대 최고. */
export function DivisionIcon({ id, matchType, px = 40, dim = false }: { id: number; matchType: number; px?: number; dim?: boolean }) {
  const src = divisionIcon(id, matchType);
  const name = `${matchType === 52 ? "감독모드" : "공식경기"} ${divisionName(id)}${dim ? " (역대 최고)" : ""}`;
  const [bad, setBad] = useState<string | null>(null);
  if (src && bad !== src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={dim ? "dicon dicon-dim" : "dicon"} src={src} alt={name} width={px} height={px} onError={() => setBad(src)} />;
  return <span className={dim ? "dicon dnone dicon-dim" : "dicon dnone"} style={{ minWidth: px, minHeight: px }}>{name}</span>;
}
