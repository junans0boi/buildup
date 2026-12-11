"use client";

import { useState } from "react";
import { bigNum, parseAmount } from "@/lib/format";
import { CHICKEN_WON, nopayFromWon } from "@/lib/fun/model";

export function NoPay() {
  const [text, setText] = useState("");
  const won = parseAmount(text);
  const r = won === null ? null : nopayFromWon(won);
  return (
    <div>
      <label className="block max-w-xs">
        <span className="font-semibold">지금까지 쓴 돈 (원)</span>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="예: 50만"
          aria-invalid={text !== "" && won === null}
          className="mt-1 w-full min-h-11 px-3 rounded-lg border border-[#33445C] bg-stand2 font-semibold num text-base placeholder:text-[#8493A6] placeholder:font-normal focus:border-amber aria-invalid:border-warn"
        />
      </label>
      <p className="mt-3 text-lg font-bold" aria-live="polite">
        {r === null
          ? text === "" ? "금액을 넣으면 무엇과 같은지 바꿔 드려요." : "숫자와 만·억만 써 주세요. 예: 50만"
          : `${bigNum(r.cash)}원은 ${bigNum(r.fc)} FC, 치킨 ${r.chicken.toLocaleString("ko-KR")}마리예요.`}
      </p>
      <p className="mt-1 text-[15px] text-mute">
        1원 = 1캐시, 10캐시 = 1 FC로 바꿨어요(웹샵 99,000캐시 = 9,900 FC). 치킨은 1마리 {CHICKEN_WON.toLocaleString("ko-KR")}원으로 잡은{" "}
        <span className="text-warn">비공식</span> 기준이에요. 충전 보너스·할인은 넣지 않았어요. 입력한 금액은 어디에도 저장하지 않아요.
      </p>
    </div>
  );
}
