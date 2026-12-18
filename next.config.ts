import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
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
