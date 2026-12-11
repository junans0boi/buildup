"use client";

import { useState } from "react";
import { gamesToTarget } from "@/lib/analysis/diagnose";

const FIELDS = [
  { key: "w", label: "지금까지 이긴 판", min: 0, max: undefined },
  { key: "g", label: "지금까지 한 판", min: 1, max: undefined },
  { key: "t", label: "목표 승률 (%)", min: 1, max: 99 },
  { key: "p", label: "앞으로 예상 승률 (%)", min: 0, max: 100 },
] as const;
type Key = (typeof FIELDS)[number]["key"];

export function WinRateCalc({ wins, games }: { wins: number; games: number }) {
  const [v, setV] = useState<Record<Key, string>>({ w: String(wins), g: String(games), t: "60", p: "65" });
  const r = gamesToTarget(...(["w", "g", "t", "p"] as const).map((k) => parseFloat(v[k])) as [number, number, number, number]);
  return (
    <>
      <form className="mt-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 max-w-4xl" noValidate onSubmit={(e) => e.preventDefault()}>
        {FIELDS.map((f) => (
          <div key={f.key}>
            <label htmlFor={`c-${f.key}`} className="block font-semibold text-mute">{f.label}</label>
            <input id={`c-${f.key}`} type="number" inputMode="numeric" min={f.min} max={f.max} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} className="num mt-1 w-full h-12 px-3 rounded-lg bg-stand2 border border-[#33445C] focus:border-amber text-xl font-bold" />
          </div>
        ))}
      </form>
      <p className="rc-lead mt-5" aria-live="polite">
        {"err" in r ? r.err : "done" in r ? `지금 승률 ${r.now.toFixed(1)}%로 이미 목표에 닿았어요.` : <>앞으로 <em className="num text-[22px]">{r.n}</em>판을 더 하면 목표 승률에 닿아요.</>}
      </p>
      {"n" in r && <p className="text-mute">지금 승률은 {r.now.toFixed(1)}%예요. {r.n}판 중 약 {r.wins}판을 이기는 계산이에요.</p>}
    </>
  );
}
