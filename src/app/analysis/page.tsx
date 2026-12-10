import type { Metadata } from "next";
import { SearchForm } from "../record/SearchForm";

export const metadata: Metadata = { title: "플레이 분석 - 빌드업" };

export default function AnalysisSearchPage() {
  return (
    <main>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-10 pb-20">
          <h1 className="text-[36px] sm:text-[44px] leading-[1.1] font-black tracking-tight">플레이 분석</h1>
          <p className="mt-3 mb-8 text-white/75 max-w-[40em]">최근 공식경기를 같은 경기 상대, 같은 선수를 쓴 랭커와 비교해서 약점 3개와 고치는 방법을 알려 드려요.</p>
          <SearchForm base="/analysis" button="분석하기" />
          <p className="mt-3 text-[15px] text-white/60">게임 기록은 2시간 늦게 반영돼요. 방금 끝난 경기는 아직 안 보일 수 있어요.</p>
        </div>
      </section>
    </main>
  );
}
