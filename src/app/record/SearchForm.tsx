"use client";

import { useRouter } from "next/navigation";

export function SearchForm({ defaultValue = "", base = "/record", button = "전적 보기", suffix = "" }: { defaultValue?: string; base?: string; button?: string; suffix?: string }) {
  const router = useRouter();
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
      <label htmlFor="nick" className="block text-[15px] font-bold text-white/80">FC온라인 닉네임</label>
      <div className="mt-1 flex">
        <input id="nick" name="nick" defaultValue={defaultValue} required autoComplete="off" className="flex-1 min-w-0 h-12 px-4 bg-white text-ink" />
        <button className="h-12 px-6 bg-lime text-navy font-black">{button}</button>
      </div>
    </form>
  );
}
