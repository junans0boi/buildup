import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // 플레이 분석은 전적 화면(/record/[닉네임])으로 합쳤다. 예전 주소는 쿼리(n·tc·tf)를 그대로 넘기고, mode=manager만 type=52로 바꾼다.
  async redirects() {
    return [
      { source: "/analysis", destination: "/record", permanent: true },
      // 스쿼드 히스토리는 전적·분석의 '교체 효과' 탭으로 옮겼다. 쿼리(type 등)는 그대로 넘어간다.
      { source: "/analysis/:nickname/history", destination: "/record/:nickname?tab=swap", permanent: true },
      { source: "/analysis/:nickname", has: [{ type: "query", key: "mode", value: "manager" }], destination: "/record/:nickname?type=52", permanent: true },
      { source: "/analysis/:nickname", destination: "/record/:nickname", permanent: true },
    ];
  },
  partialPrefetching: true,
  experimental: {
    // 한 번 본 동적 화면(전적·분석·검색 결과)을 5분 동안 브라우저에서 다시 쓴다. 메뉴를 오가도 서버·넥슨을 다시 부르지 않는다.
    // 5분은 경기 목록 서버 캐시(TTL.matchList)와 같다. 글쓰기처럼 바뀌는 곳은 revalidatePath로 바로 비운다.
    staleTimes: { dynamic: 300 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
