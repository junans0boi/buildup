"use client";

import { useRouter } from "next/navigation";

/** 홈 히어로의 닉네임 검색. 같은 닉네임으로 전적이나 분석으로 간다(record/SearchForm은 목적지가 하나라 따로 둠). */
export function NickSearch({ className }: { className?: string }) {
  const router = useRouter();
  return (
    <form
      role="search"
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const nick = String(new FormData(e.currentTarget).get("nick") ?? "").trim();
        const to = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "analysis" ? "analysis" : "record";
        if (nick) router.push(`/${to}/${encodeURIComponent(nick)}`);
      }}
    >
      <label className="field">
        <span className="sr-only">구단주 닉네임</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9DAABB" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input type="search" name="nick" required autoComplete="off" placeholder="구단주 닉네임 (예: 빌드업초보)" />
      </label>
      <button value="record" className="btn pri">전적 보기</button>
      <button value="analysis" className="btn ghost">분석 보기</button>
    </form>
  );
}
