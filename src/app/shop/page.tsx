import type { Metadata } from "next";
import { ShopCalc } from "./ShopCalc";

export const metadata: Metadata = { title: "현질 계산 - 빌드업" };

export default function ShopPage() {
  return (
    <main className="max-w-page mx-auto px-5 pt-8 pb-16">
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">현질 계산</h1>
      <p className="mt-1.5 mute max-w-[44em]">
        가진 FC를 넣으면 지금 웹 상점 상품 중 기댓값이 가장 큰 조합을 골라 드려요. 확률은 넥슨이 공개한 값을 그대로 써요.
      </p>
      <div className="mt-6 space-y-8">
        <ShopCalc />
      </div>
    </main>
  );
}
