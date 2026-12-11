import type { Metadata } from "next";
import { Saira_Condensed } from "next/font/google";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

// 제목·숫자·OVR 글꼴. globals.css의 font-num, .num, var(--cond)가 --font-saira를 쓴다.
const saira = Saira_Condensed({ weight: ["600", "700", "800"], subsets: ["latin"], variable: "--font-saira" });

export const metadata: Metadata = {
  title: "빌드업 - FC온라인 선수 키우기 도우미",
  description: "선수를 고르면 특성, 훈련코치, 집중훈련까지 한 번에 알려 주는 FC온라인 초보자용 사이트",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={saira.variable}>
      <head>
        {/* 본문 글꼴 Pretendard는 Google Fonts에 없어 CDN. 루트 레이아웃이라 모든 페이지에 적용된다 */}
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css" />
      </head>
      <body className="min-h-screen flex flex-col">
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
