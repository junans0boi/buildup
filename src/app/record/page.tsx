import type { Metadata } from "next";
import { NICK_HOWTO } from "./LookupHelp";
import { SearchForm } from "./SearchForm";

export const metadata: Metadata = { title: "전적 검색 - 빌드업" };

export default function RecordSearchPage() {
  return (
    <main className="max-w-page mx-auto px-5 pt-7 pb-14">
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">전적 검색</h1>
      <p className="mt-1.5 mb-6 text-mute max-w-[36em]">닉네임을 넣으면 최근 경기 결과와 슛, 패스, 득점 시간을 한 번에 볼 수 있어요.</p>
      <SearchForm />
      <p className="mt-3 text-mute max-w-2xl">{NICK_HOWTO}</p>
      <p className="mt-1 text-mute">게임 기록은 2시간 늦게 반영돼요. 방금 끝난 경기는 아직 안 보일 수 있어요.</p>
    </main>
  );
}
