"use client";

import { useEffect, useRef, useState } from "react";

type Phase = "idle" | "wait" | "go" | "early" | "done";

export function Reaction() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [ms, setMs] = useState(0);
  const [best, setBest] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const t0 = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  function press() {
    if (phase === "wait") {
      clearTimeout(timer.current);
      setPhase("early");
    } else if (phase === "go") {
      const v = Math.round(performance.now() - t0.current);
      setMs(v);
      setBest(best ? Math.min(best, v) : v);
      setPhase("done");
    } else {
      setPhase("wait");
      timer.current = setTimeout(() => {
        t0.current = performance.now();
        setPhase("go");
      }, 1000 + Math.random() * 2000);
    }
  }

  const text = {
    idle: "시작하려면 누르세요",
    wait: "기다리세요...",
    go: "지금 누르세요",
    early: "너무 일찍 눌렀어요. 다시 해 보세요",
    done: `${ms}ms. 다시 하려면 누르세요`,
  }[phase];

  return (
    <section id="mini" className="box min-w-0 flex flex-col scroll-mt-20" aria-labelledby="h-mini">
      <h2 id="h-mini" className="text-[19px] font-bold mx-5 sm:mx-6 mt-5">미니게임: 반응 속도</h2>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="text-lg font-bold">네모가 초록으로 바뀌면 바로 눌러요.</p>
        <p className="mt-1 text-[15px] text-mute">너무 일찍 누르면 다시 해야 해요. 점수는 저장하지 않아요. 키보드는 스페이스나 엔터로 눌러요.</p>
        <button
          type="button"
          onClick={press}
          aria-live="assertive"
          className={`mt-4 w-full min-h-40 flex-1 rounded-lg border text-xl font-extrabold ${phase === "go" ? "bg-pos-mf border-pos-mf text-night" : phase === "wait" ? "bg-stand2 border-[#33445C] text-mute" : phase === "early" ? "bg-night border-warn text-warn" : "bg-night border-rule"}`}
        >
          {text}
        </button>
        <p className="mt-3 text-[15px] text-mute" aria-live="polite">
          가장 빠른 기록: {best ? `${best}ms (200~300ms면 보통이에요)` : "아직 없어요"}
        </p>
      </div>
    </section>
  );
}
