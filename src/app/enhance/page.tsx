import type { Metadata } from "next";
import { EnhanceTabs } from "./EnhanceTabs";
import { Enhancer } from "./Enhancer";
import "./enhance.css";
import { FeeCalculator } from "./FeeCalculator";
import { FeeHelp } from "./Help";

export const metadata: Metadata = { title: "육성 계산기 - 빌드업" };

export default function EnhancePage() {
  return (
    <>
      <section className="band">
        <div className="max-w-page mx-auto px-5 pt-10 pb-4">
          <h1 className="text-[30px] sm:text-[38px] leading-tight font-black tracking-tight">육성 계산기</h1>
          <p className="mt-2 text-white/75 max-w-[40em]">
            선수를 몇 강까지 올릴지 정하면, 평균 몇 번 시도하고 얼마가 드는지 알려 드려요. 게임처럼 직접 강화해 볼 수도 있어요.
            팔 때 떼이는 수수료는 옆 탭에서 계산해요.
          </p>
        </div>
      </section>
      <EnhanceTabs enhance={<Enhancer />} fee={<><FeeHelp /><FeeCalculator /></>} />
    </>
  );
}
