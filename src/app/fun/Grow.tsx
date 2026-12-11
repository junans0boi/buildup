"use client";

import { useState } from "react";
import { Term } from "@/components/Term";
import { josa } from "@/lib/format";
import { GROW_START_OVR, GROW_WEEKS, TRAININGS, grownOvr } from "@/lib/fun/model";

export function Grow() {
  const [picks, setPicks] = useState<number[]>([]); // 주마다 고른 TRAININGS의 번호
  const week = picks.length;
  const ovr = grownOvr(picks.map((i) => TRAININGS[i].gain));
  const lastPick = week ? TRAININGS[picks[week - 1]] : null;
  const full = week >= GROW_WEEKS;

  return (
    <section id="grow" className="box scroll-mt-20" aria-labelledby="h-grow">
      <h2 id="h-grow" className="text-[19px] font-bold mx-5 sm:mx-6 mt-5">선수 키우기 <span className="text-[15px] text-warn">예시</span></h2>
      <div className="p-5 sm:p-6">
        <p className="text-lg font-bold">15세 유망주를 {GROW_WEEKS}주 동안 키워 봐요.</p>
        <p className="mt-1 text-[15px] text-mute">
          주마다 훈련 하나를 고르면 <Term name="OVR" />이 올라요. 오르는 폭은 지어낸 예시라서 실제 게임의 성장과는 달라요.
        </p>
        <div className="mt-4 rounded-lg border border-rule bg-stand2 p-5 max-w-md">
          <p className="font-bold">예시 유망주, ST, 15세</p>
          <p className="mt-1">
            OVR <span className="num text-[34px] text-amber">{ovr}</span>{" "}
            <span className="text-[15px] text-mute num">{week} / {GROW_WEEKS}주</span>
          </p>
          <span className="block mt-2 h-1.5 rounded-full bg-[#0E1520] overflow-hidden"><i className="block h-full bg-amber" style={{ width: `${(week / GROW_WEEKS) * 100}%` }} /></span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {TRAININGS.map((t, i) => (
            <button
              key={t.name}
              type="button"
              aria-disabled={full}
              onClick={() => !full && setPicks([...picks, i])}
              className={`chip ${full ? "opacity-50 cursor-not-allowed" : "text-chalk"}`}
            >
              {t.name} <span className="num text-[15px] text-mute">+{t.gain}</span>
            </button>
          ))}
          <button type="button" onClick={() => setPicks([])} className="min-h-11 px-3 text-mute font-semibold underline underline-offset-4 hover:text-chalk">처음부터</button>
        </div>
        <p className="mt-4 text-[15px]" aria-live="polite">
          {lastPick
            ? `${week}주 차: ${josa(lastPick.name, "으로/로")} OVR +${lastPick.gain}.${full ? ` 다 키웠어요. 마지막 OVR은 ${josa(String(ovr), "이에요/예요")}(예시). 시작은 ${josa(String(GROW_START_OVR), "이었어요/였어요")}.` : ""}`
            : "훈련을 골라 보세요."}
        </p>
      </div>
    </section>
  );
}
