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
            가진 FC를 넣으면, 지금 웹 상점 상품 중 평균(기댓값)이 가장 크게 나오는 조합을 계산해요. 확률은 넥슨이 공개한 값을 그대로 써요.
          </p>
          <ol className="steps mt-6 max-w-2xl max-sm:flex-col" aria-label="할 일">
            <li>1. 가진 FC 넣기</li>
            <li>2. 추천 조합 보기</li>
            <li>3. 확률표 자세히</li>
          </ol>
        </div>
      </section>
      <main className="max-w-page mx-auto px-5 pt-8 pb-16 space-y-8">
        <ShopCalc />
      </main>
    </>
  );
}
