"use client";

import dynamic from "next/dynamic";

// 확률표·선수 가치(약 140KB)를 따로 받고, 난수와 캔버스만 쓰는 화면이라 서버에서 그리지 않는다.
export const SpecialLoader = dynamic(() => import("./SpecialShop"), {
  ssr: false,
  loading: () => <div className="box min-h-[1100px]" />,
});
