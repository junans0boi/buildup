"use client";

import { useEffect, useRef, useState } from "react";
import type { OvrPosition } from "@/lib/ovr";
import { enhanceBonus } from "@/lib/player/ability";
import type { SquadCard } from "@/lib/squad/queries";
import { pickCandidates } from "./actions";
import { Face, lcls } from "./ui";

interface Props {
  /** 후보 자리는 null: 카드 대표 포지션 OVR로 본다. */
  pos: OvrPosition | null; label: string; payLeft: number; taken: Set<number>; filled: boolean;
  pick: (c: SquadCard, lv: number) => void; remove: () => void; close: () => void;
}

/** 자리에 놓을 선수 고르기. 검색 전에는 그 자리 랭커 카드를 이 자리 OVR 순으로. */
export function PickModal(p: Props) {
  const [q, setQ] = useState(""), [asked, setAsked] = useState("");
  const [rows, setRows] = useState<SquadCard[] | null>(null);
  const [sort, setSort] = useState<"ovr" | "pay">("ovr"), [inPay, setInPay] = useState(true), [lv, setLv] = useState(1);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    let on = true;
    pickCandidates(p.pos ?? "", asked).then((x) => on && setRows(x)).catch(() => on && setRows([]));
    return () => { on = false; };
  }, [p.pos, asked]);
  const ovr = (c: SquadCard) => { const a = c.ability; const k = p.pos ?? a?.position; return a && k ? a.positionOvr[k] : undefined; };
  const list = (rows ?? [])
    .filter((c) => !inPay || (c.ability?.pay ?? 0) <= p.payLeft)
    .sort((a, b) => (sort === "ovr" ? (ovr(b) ?? 0) - (ovr(a) ?? 0) : (a.ability?.pay ?? 0) - (b.ability?.pay ?? 0)));
  return (
    <div className="modal-wrap open" role="dialog" aria-modal="true" aria-labelledby="mtitle" onClick={(e) => e.target === e.currentTarget && p.close()}>
      <div className="modal">
        <div className="bg-navy text-white px-5 py-4 flex items-center gap-3">
          <h2 id="mtitle" className="text-[22px] font-extrabold flex-1"><b className={`num ${lcls(p.pos ?? "CM")}`} style={{ color: "var(--pcol)" }}>{p.label}</b> 자리에 선수 놓기</h2>
          {p.filled && <button type="button" onClick={p.remove} className="h-10 px-3 border border-white/25 font-bold text-[#FF8A8E]">이 자리 비우기</button>}
          <button type="button" onClick={p.close} className="h-10 w-10 border border-white/25 text-[20px]" aria-label="닫기">×</button>
        </div>
        <div className="grid md:grid-cols-[minmax(0,1fr)_260px] min-h-0 flex-1">
          <div className="p-5 max-sm:p-4 overflow-y-auto min-h-0">
            <form className="flex" role="search" onSubmit={(e) => { e.preventDefault(); setRows(null); setAsked(q.trim()); }}>
              <label htmlFor="pick-q" className="sr-only">선수 이름</label>
              <input id="pick-q" ref={input} value={q} onChange={(e) => setQ(e.target.value)} maxLength={40} placeholder="선수 이름 (예: 케인)" className="flex-1 min-w-0 h-11 px-3 border-2 border-line" />
              <button className="h-11 px-5 bg-navy text-white font-bold">찾기</button>
            </form>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[15px]">
              <span className="mseg" role="group" aria-label="정렬">
                <button type="button" aria-pressed={sort === "ovr"} onClick={() => setSort("ovr")}>{p.pos ?? "대표"} OVR순</button>
                <button type="button" aria-pressed={sort === "pay"} onClick={() => setSort("pay")}>급여 낮은 순</button>
              </span>
              <label className="flex items-center gap-2 md:hidden"><input type="checkbox" className="w-5 h-5" checked={inPay} onChange={(e) => setInPay(e.target.checked)} /> 남은 급여 안만</label>
            </div>
            <p className="mt-3 text-[15px] text-muted">
              {asked ? <>&ldquo;{asked}&rdquo; 검색 결과예요.</> : p.pos ? <>공식경기 랭커가 이 자리에 많이 쓴 카드예요.</> : <>공식경기 랭커가 많이 쓴 카드예요.</>} 능력치를 모은 카드만 나와요. 남은 급여 <b className="num text-ink">{p.payLeft}</b>.
            </p>
            {!rows ? <p className="mt-4 text-muted">불러오는 중이에요.</p> : list.length === 0 ? <p className="mt-4 text-muted">맞는 카드가 없어요.{inPay && " '남은 급여 안만'을 끄면 더 보여요."}</p> : (
              <ol className="mt-2 divide-y divide-line border-y border-line">
                {list.map((c) => {
                  const taken = p.taken.has(c.spid), o = ovr(c);
                  return (
                    <li key={c.spid}>
                      <button type="button" className="srow" aria-disabled={taken || undefined} onClick={() => !taken && p.pick(c, lv)}>
                        <span className="w-12 h-12 bg-navy overflow-hidden"><Face spid={c.spid} className="w-full h-full object-contain object-bottom" /></span>
                        <span className="min-w-0">
                          <span className="block font-bold truncate">{c.name}</span>
                          <span className="text-[13px] flex items-center gap-1.5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {c.classImg && <img src={c.classImg} alt={c.className ?? ""} className="h-3.5" />}
                            <span className="text-muted num">{c.ability?.position}</span>{taken && <span className="text-muted">스쿼드에 있음</span>}
                          </span>
                        </span>
                        <span className="text-right"><span className="block num text-[22px] font-bold leading-none">{o === undefined ? "-" : o + enhanceBonus(lv)}</span><span className="text-[12px] text-muted num">{p.pos ?? c.ability?.position} {lv}강</span></span>
                        <span className="text-right hide-sm"><span className="block num font-bold">{c.ability?.position ? c.ability.positionOvr[c.ability.position] ?? "-" : "-"}</span><span className="text-[12px] text-muted num">{c.ability?.position}</span></span>
                        <span className="text-right"><span className="block num font-bold">{c.ability?.pay ?? "-"}</span><span className="text-[12px] text-muted">급여</span></span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
          <aside className="max-md:hidden border-l border-line p-5 overflow-y-auto bg-[#F7F9FB] space-y-5 text-[15px]">
            <div><p className="font-bold">급여</p><label className="mt-1 flex items-center gap-2"><input type="checkbox" className="w-5 h-5" checked={inPay} onChange={(e) => setInPay(e.target.checked)} /> 남은 급여({p.payLeft}) 안만</label></div>
            <div><label htmlFor="pick-lv" className="font-bold">놓을 강화</label>
              <select id="pick-lv" value={lv} onChange={(e) => setLv(Number(e.target.value))} className="mt-1 h-10 px-2 border-2 border-line bg-white num w-full">
                {Array.from({ length: 13 }, (_, i) => <option key={i} value={i + 1}>{i + 1}강</option>)}
              </select></div>
          </aside>
        </div>
      </div>
    </div>
  );
}
