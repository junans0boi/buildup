"use client";

import { useId, useState } from "react";
import { findCards, type CardHit } from "./actions";

/** 이름으로 카드 하나 고르기. 고르면 목록을 닫고 이름만 보여 준다. */
export function CardSearch({ label, card, onPick }: { label: string; card: CardHit | null; onPick: (c: CardHit | null) => void }) {
  const id = useId();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<CardHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  if (card)
    return (
      <div>
        <span className="font-semibold">{label}</span>
        <p className="mt-1 flex items-center gap-2 min-h-11 pl-3 pr-1 rounded-lg border border-[#33445C] bg-stand2">
          <span className="flex-1 min-w-0 truncate font-semibold">{card.className && <span className="text-mute font-normal">{card.className} </span>}{card.name}</span>
          <button type="button" className="min-h-11 px-3 rounded-md text-[15px] font-semibold text-amber hover:underline underline-offset-4" onClick={() => { onPick(null); setRows(null); }}>바꾸기</button>
        </p>
      </div>
    );
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{label}</label>
      <form className="mt-1 flex gap-2" role="search" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setRows(await findCards(q).catch(() => []));
        setBusy(false);
      }}>
        <input id={id} value={q} onChange={(e) => setQ(e.target.value)} maxLength={40} placeholder="선수 이름 (예: 케인)" className="en-in mt-0! flex-1 min-w-0" />
        <button className="btn ghost disabled:opacity-60" disabled={busy}>{busy ? "찾는 중" : "찾기"}</button>
      </form>
      {rows && (rows.length === 0 ? <p className="mt-1 text-[15px] text-mute">맞는 카드가 없어요.</p> : (
        <ul className="mt-1 max-h-60 overflow-y-auto rounded-lg border border-rule divide-y divide-rule bg-stand2">
          {rows.map((c) => (
            <li key={c.spid}>
              <button type="button" className="w-full text-left px-3 min-h-11 hover:bg-stand" onClick={() => onPick(c)}>
                {c.className && <span className="text-mute text-[15px]">{c.className} </span>}<span className="font-semibold">{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
