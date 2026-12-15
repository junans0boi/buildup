"use client";

import { useState } from "react";
import { canonTrait, traitIcon } from "@/lib/squad/setup";

/**
 * 특성·훈련코치 넥슨 아이콘(src/lib/squad/setup.ts RAW 번호표). 스쿼드메이커·선수 상세 공용.
 * 번호를 모르거나 이미지를 못 불러오면 tile이면 첫 글자 타일, 아니면 아무것도 그리지 않는다(옆의 이름 글자가 대신한다).
 */
export function TraitIcon({ name, px = 28, tile = true }: { name: string; px?: number; tile?: boolean }) {
  const src = traitIcon(canonTrait(name));
  const [bad, setBad] = useState<string | null>(null);
  if (src && bad !== src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="ticon" src={src} alt="" width={px} height={px} loading="lazy" onError={() => setBad(src)} />;
  return tile ? <span className="ticon tnone" style={{ width: px, height: px }} aria-hidden="true">{name[0]}</span> : null;
}
