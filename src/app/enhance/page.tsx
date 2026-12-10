import type { Metadata } from "next";
import { Enhancer } from "./Enhancer";
import { FeeCalculator } from "./FeeCalculator";

export const metadata: Metadata = { title: "육성 계산기 - 빌드업" };

export default function EnhancePage() {
  return (
    <>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-10 pb-16">
          <h1 className="text-[30px] sm:text-[38px] leading-tight font-black tracking-tight">육성 계산기</h1>
          <p className="mt-2 text-white/75 max-w-[40em]">
            선수를 몇 강까지 올릴지 정하면, 평균 몇 번 시도하고 얼마가 드는지 알려 드려요. 버튼으로 직접 강화해 볼 수도 있어요.
          </p>
          <a href="#fee" className="btn-ghost mt-5 text-white">이적시장 수수료 계산기로 바로 가기</a>
        </div>
      </section>
      <main className="max-w-page mx-auto px-5 pt-8 pb-16 space-y-8">
        <Enhancer />
        <FeeCalculator />
      </main>
    </>
  );
}
