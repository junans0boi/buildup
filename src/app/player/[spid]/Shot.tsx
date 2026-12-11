"use client";

import { photoFallback, photoRef } from "@/components/PlayerCard";

/** 시즌 사진(playersAction) → 없으면 기본 얼굴 → 그것도 없으면 숨김. PlayerCard와 같은 순서. */
export function Shot({ spid, alt }: { spid: number; alt: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={photoRef(spid)} src={`https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/playersAction/p${spid}.png`} alt={alt}
      onError={(e) => photoFallback(e.currentTarget, spid)} />
  );
}
