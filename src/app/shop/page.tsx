import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { sharedPool } from "@/db/pool";
import { loadShop } from "@/lib/shop/load";
import { ShopCalc } from "./ShopCalc";

export const metadata: Metadata = { title: "현질 계산 - 빌드업" };

// 승인 목업: .claude/mockups/shop-v3.html (12-21). 값은 매일 00:10 KST 수집기(pnpm collect:shop)가 채운 표만 읽는다.
export default function ShopPage() {
  return (
    <main className="max-w-[880px] mx-auto px-4 pt-6 pb-16">
      <Suspense fallback={<ShopCalc items={[]} na={[]} now={null} />}>
        <Shop />
      </Suspense>
    </main>
  );
}

async function Shop() {
  await connection();
  let data: Awaited<ReturnType<typeof loadShop>> = { items: [], na: [] };
  try {
    data = await loadShop(sharedPool());
  } catch (e) {
    console.error("현질 계산 값 읽기 실패", e); // 표가 아직 없거나 DB가 멈춤 → '값을 받는 중'으로 보인다
  }
  return <ShopCalc items={data.items} na={data.na} now={new Date().toISOString()} />;
}
