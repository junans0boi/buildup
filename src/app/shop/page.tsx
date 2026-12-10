import type { Metadata } from "next";
import { ShopCalc } from "./ShopCalc";

export const metadata: Metadata = { title: "현질 계산 - 빌드업" };

export default function ShopPage() {
  return (
    <>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-10 pb-16">
          <h1 className="text-[30px] sm:text-[38px] leading-tight font-black tracking-tight">현질 계산</h1>
          <p className="mt-2 text-white/75 max-w-[40em]">
            FC를 쓰기 전에, 상자와 선수팩을 열면 평균 얼마가 나오는지 계산해요. 확률은 넥슨이 공개한 값을 그대로 써요.
          </p>
          <ol className="steps mt-6 max-w-2xl max-sm:flex-col" aria-label="할 일">
            <li>1. 상품 고르기</li>
            <li>2. 가치·가격 넣기</li>
            <li>3. 기댓값 보기</li>
          </ol>
        </div>
      </section>
      <main className="max-w-page mx-auto px-5 pt-8 pb-16 space-y-8">
        <ShopCalc />
      </main>
    </>
  );
}
