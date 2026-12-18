"use client";

import { useEffect, useState } from "react";
import { officialRankOf } from "@/lib/rank/actions";
import type { RankResult } from "@/lib/rank/rank";

const AGAIN_MS = 2500;
const MAX_ROUNDS = 20;

// 닉네임마다 한 번만 묻는다. 머리 엠블럼과 "공식경기 지금" 칸이 같은 답을 나눠 쓰고, 다른 화면으로 가도 탭이 열려 있는 동안 다시 쓴다.
// shortcut: 아무도 보지 않아도 끝까지(최대 20번) 묻는다. 서버가 같은 이름은 합치니 늘어나는 넥슨 요청은 없다.
const asked = new Map<string, Promise<RankResult>>();

async function poll(nickname: string): Promise<RankResult> {
  for (let round = 1; ; round++) {
    const v = await officialRankOf(nickname).catch((): RankResult => ({ ok: false, reason: "" }));
    if (v.ok || !v.wait) return v;
    if (round >= MAX_ROUNDS) return { ok: false, reason: "" };
    await new Promise((r) => setTimeout(r, AGAIN_MS));
  }
}

function currentRank(nickname: string) {
  let p = asked.get(nickname);
  if (!p) {
    p = poll(nickname);
    asked.set(nickname, p);
    // 실패는 남기지 않아 다음에 열면 다시 묻는다
    p.then((v) => v.ok || asked.delete(nickname));
  }
  return p;
}

/** 지금 공식경기 등급. 받기 전이면 null. */
export function useCurrentRank(nickname: string): RankResult | null {
  const [got, setGot] = useState<{ nickname: string; r: RankResult } | null>(null);
  useEffect(() => {
    let live = true;
    currentRank(nickname).then((r) => live && setGot({ nickname, r }));
    return () => {
      live = false;
    };
  }, [nickname]);
  return got?.nickname === nickname ? got.r : null;
}
