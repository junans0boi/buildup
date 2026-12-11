"use client";

import { playerImageUrl } from "@/lib/player/search";

/** 시즌 사진(playersAction) → 없으면 기본 얼굴 → 그것도 없으면 숨김. PlayerCard와 같은 순서. */
export function Shot({ spid, alt }: { spid: number; alt: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/playersAction/p${spid}.png`} alt={alt} onError={(e) => {
      const el = e.currentTarget;
      if (el.dataset.f) el.style.visibility = "hidden";
      else { el.dataset.f = "1"; el.src = playerImageUrl(spid); }
    }} />
  );
}
