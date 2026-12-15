"use client";

import { useState } from "react";
import { divisionIcon, divisionName } from "@/lib/record/division";

/** 넥슨 공식 등급 엠블럼(src/lib/record/division.ts). 이미지를 못 불러오면 등급 이름 글자로 대신한다. */
export function DivisionIcon({ id, matchType, px = 40 }: { id: number; matchType: number; px?: number }) {
  const src = divisionIcon(id, matchType);
  const name = `${matchType === 52 ? "감독모드" : "공식경기"} ${divisionName(id)}`;
  const [bad, setBad] = useState<string | null>(null);
  if (src && bad !== src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="dicon" src={src} alt={name} width={px} height={px} onError={() => setBad(src)} />;
  return <span className="dicon dnone" style={{ minWidth: px, minHeight: px }}>{name}</span>;
}
