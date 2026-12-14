"use client";

import dynamic from "next/dynamic";

// 화면 공유·캔버스·localStorage만 쓰는 도구라 서버에서 그리지 않는다.
export const PackLoader = dynamic(() => import("./PackCover"), {
  ssr: false,
  loading: () => <div className="w-full aspect-video max-h-[80dvh] rounded-lg bg-black" />,
});
