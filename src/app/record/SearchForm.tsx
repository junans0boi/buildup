"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { readNicks, rememberNick } from "../home/recent";

// 전적·분석·히스토리를 오갈 때(머리 메뉴는 닉네임을 안 넘긴다) 다시 치지 않게 마지막 닉네임을 이 브라우저에만 둔다.
export const LAST_NICK = "buildup:last-nick";

/** recent: 아래에 '최근 본 구단주' 칩(전적·분석 첫 화면). */
export function SearchForm({ defaultValue = "", base = "/record", button = "전적·분석 보기", suffix = "", recent = false }: { defaultValue?: string; base?: string; button?: string; suffix?: string; recent?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [nicks, setNicks] = useState<string[]>([]);
  // 저장소는 브라우저에만 있어 그린 뒤에 읽는다
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => void (recent && setNicks(readNicks())), [recent]);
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
    <>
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
    {nicks.length > 0 && (
      <p className="mt-3 flex flex-wrap items-center gap-2 text-[14px] text-mute">
        최근 본 구단주
        {nicks.map((n) => <Link key={n} href={`${base}/${encodeURIComponent(n)}${suffix}`} className="inline-flex items-center min-h-9 px-3 rounded-full bg-stand2 border border-rule text-chalk">{n}</Link>)}
      </p>
    )}
    </>
  );
}
