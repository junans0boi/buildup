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
        <p className="mt-1 flex items-center gap-2 min-h-11 px-3 border-2 border-line bg-white">
          <span className="flex-1 min-w-0 truncate font-semibold">{card.className && <span className="text-muted font-normal">{card.className} </span>}{card.name}</span>
          <button type="button" className="h-9 px-3 border border-line text-[15px] font-semibold" onClick={() => { onPick(null); setRows(null); }}>바꾸기</button>
        </p>
      </div>
    );
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{label}</label>
      <form className="mt-1 flex" role="search" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setRows(await findCards(q).catch(() => []));
        setBusy(false);
      }}>
        <input id={id} value={q} onChange={(e) => setQ(e.target.value)} maxLength={40} placeholder="선수 이름 (예: 케인)" className="flex-1 min-w-0 h-11 px-3 border-2 border-line bg-white" />
        <button className="h-11 px-4 bg-navy text-white font-bold" disabled={busy}>찾기</button>
      </form>
      {rows && (rows.length === 0 ? <p className="mt-1 text-[15px] text-muted">맞는 카드가 없어요.</p> : (
        <ul className="mt-1 max-h-60 overflow-y-auto border-2 border-line divide-y divide-line bg-white">
          {rows.map((c) => (
            <li key={c.spid}>
              <button type="button" className="w-full text-left px-3 min-h-11 hover:bg-[#F2F5F8]" onClick={() => onPick(c)}>
                {c.className && <span className="text-muted text-[15px]">{c.className} </span>}<span className="font-semibold">{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
