import type { Metadata } from "next";
import { NICK_HOWTO } from "./LookupHelp";
import { SearchForm } from "./SearchForm";

export const metadata: Metadata = { title: "전적 검색 - 빌드업" };

export default function RecordSearchPage() {
  return (
    <main>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-10 pb-20">
          <h1 className="text-[36px] sm:text-[44px] leading-[1.1] font-black tracking-tight">전적 검색</h1>
          <p className="mt-3 mb-8 text-white/75 max-w-[36em]">닉네임을 넣으면 최근 경기 결과와 슛, 패스, 득점 시간을 한 번에 볼 수 있어요.</p>
          <SearchForm />
          <p className="mt-3 text-[15px] text-white/75">{NICK_HOWTO}</p>
          <p className="mt-1 text-[15px] text-white/60">게임 기록은 2시간 늦게 반영돼요. 방금 끝난 경기는 아직 안 보일 수 있어요.</p>
        </div>
      </section>
    </main>
  );
}
