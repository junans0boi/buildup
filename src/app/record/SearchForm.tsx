"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { rememberNick } from "../home/recent";

// 전적·분석·히스토리를 오갈 때(머리 메뉴는 닉네임을 안 넘긴다) 다시 치지 않게 마지막 닉네임을 이 브라우저에만 둔다.
export const LAST_NICK = "buildup:last-nick";

export function SearchForm({ defaultValue = "", base = "/record", button = "전적 보기", suffix = "" }: { defaultValue?: string; base?: string; button?: string; suffix?: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try {
      if (defaultValue) {
        localStorage.setItem(LAST_NICK, defaultValue);
        rememberNick(defaultValue);
      }
      else if (input.current && !input.current.value) input.current.value = localStorage.getItem(LAST_NICK) ?? "";
    } catch { /* 저장소를 못 쓰는 브라우저는 그냥 빈 칸 */ }
  }, [defaultValue]);
  return (
    <form
      role="search"
      className="max-w-lg"
      onSubmit={(e) => {
        e.preventDefault();
        const nick = String(new FormData(e.currentTarget).get("nick") ?? "").trim();
        if (nick) router.push(`${base}/${encodeURIComponent(nick)}${suffix}`);
      }}
    >
      <label htmlFor="nick" className="block font-bold text-mute">FC온라인 닉네임</label>
      <div className="mt-1 flex gap-2">
        <span className="field flex-1 min-w-0">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9DAABB" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input ref={input} id="nick" name="nick" defaultValue={defaultValue} required autoComplete="off" placeholder="구단주 이름" />
        </span>
        <button className="btn pri min-h-12">{button}</button>
      </div>
    </form>
  );
}
