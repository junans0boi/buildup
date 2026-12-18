"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { readNicks, rememberNick } from "./home/recent";

/** 닉네임 검색 → 전적. big은 로그인 전 히어로, 아니면 '내 구단' 아래 작은 검색. */
export function NickSearch({ className, big = false, recent = false }: { className?: string; big?: boolean; recent?: boolean }) {
  const router = useRouter();
  const [nicks, setNicks] = useState<string[]>([]);
  // 저장소는 브라우저에만 있어 그린 뒤에 읽는다
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => void (recent && setNicks(readNicks())), [recent]);
  const id = big ? "home-nick" : "home-nick2";
  return (
    <>
      <form
        role="search"
        className={className}
        onSubmit={(e) => {
          e.preventDefault();
          const nick = String(new FormData(e.currentTarget).get("nick") ?? "").trim();
          if (!nick) return;
          rememberNick(nick);
          router.push(`/record/${encodeURIComponent(nick)}`);
        }}
      >
        <label htmlFor={id} className="sr-only">{big ? "FC온라인 닉네임" : "다른 구단주 닉네임"}</label>
        <input id={id} type="search" name="nick" required autoComplete="off" placeholder={big ? "구단주 닉네임을 넣어 보세요" : "다른 구단주 찾기"} />
        <button>전적 보기</button>
      </form>
      {recent && nicks.length > 0 && (
        <p data-recent>
          최근 본 구단주
          {nicks.map((n) => <Link key={n} href={`/record/${encodeURIComponent(n)}`}>{n}</Link>)}
        </p>
      )}
    </>
  );
}
