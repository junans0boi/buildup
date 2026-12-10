"use client";

import { useRouter } from "next/navigation";

/** 홈 가운데 닉네임 검색. 같은 닉네임으로 전적이나 분석으로 간다(record/SearchForm은 목적지가 하나라 따로 둠). */
export function NickSearch() {
  const router = useRouter();
  return (
    <form
      role="search"
      className="max-w-xl"
      onSubmit={(e) => {
        e.preventDefault();
        const nick = String(new FormData(e.currentTarget).get("nick") ?? "").trim();
        const to = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "analysis" ? "analysis" : "record";
        if (nick) router.push(`/${to}/${encodeURIComponent(nick)}`);
      }}
    >
      <label htmlFor="home-nick" className="block font-bold text-white/85">FC온라인 닉네임</label>
      <div className="mt-2 flex flex-wrap sm:flex-nowrap gap-2">
        <input id="home-nick" name="nick" required autoComplete="off" placeholder="닉네임을 넣어 보세요" className="w-full sm:flex-1 min-w-0 h-14 px-5 bg-white text-ink text-lg" />
        <button value="record" className="flex-1 sm:flex-none h-14 px-6 bg-lime text-navy font-black text-lg">전적 보기</button>
        <button value="analysis" className="flex-1 sm:flex-none h-14 px-6 bg-sky text-navy font-black text-lg">분석 보기</button>
      </div>
    </form>
  );
}
