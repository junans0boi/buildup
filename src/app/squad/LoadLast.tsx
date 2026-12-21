"use client";

import { useState } from "react";
import { LAST_NICK } from "../record/SearchForm";
import { lastMatchSquad, type LastMatch } from "./actions";
import { toKst } from "@/lib/record/stats";

type Ok = Extract<LastMatch, { ok: true }>;
/** 응답 날짜(넥슨 UTC) → 한국 시각 "12/5 18:14". */
const when = (d: string) => {
  const m = /^\d{4}-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(toKst(d));
  return m ? `${Number(m[1])}/${Number(m[2])} ${m[3]}:${m[4]}` : d;
};

/** 닉네임의 마지막 경기 선발·후보로 스쿼드를 채운다(PLAN 18단계). 이미 짠 스쿼드가 있으면 화면 안에서 한 번 더 묻는다. */
export function LoadLast({ dirty, apply }: { dirty: boolean; apply: (r: Ok) => void }) {
  const [nick, setNick] = useState(() => { try { return localStorage.getItem(LAST_NICK) ?? ""; } catch { return ""; } });
  const [type, setType] = useState(50);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, setPending] = useState<Ok | null>(null);
  const done = (r: Ok) => { apply(r); setPending(null); setMsg(`마지막 경기(${when(r.date)})의 선발이에요.${r.played !== r.formation ? ` ${r.played}는 스쿼드메이커에 없어 가장 비슷한 ${r.formation}로 놓았어요.` : ""} 경기 기록은 2시간쯤 늦게 반영돼요.`); };
  return (
    <div className="mt-4 rounded-lg border border-rule bg-stand p-3">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const n = nick.trim();
          setPending(null);
          if (!n) { setMsg("닉네임을 넣어 주세요."); return; }
          try { localStorage.setItem(LAST_NICK, n); } catch { /* 저장소를 못 쓰면 기억만 못 한다 */ }
          setBusy(true);
          setMsg("마지막 경기를 불러오는 중이에요.");
          const r: LastMatch = await lastMatchSquad(n, type).catch(() => ({ ok: false, error: "경기 기록을 불러오지 못했어요. 잠시 뒤 다시 해 주세요." }));
          setBusy(false);
          if (!r.ok) setMsg(r.error);
          else if (dirty) { setPending(r); setMsg(""); }
          else done(r);
        }}
      >
        <label className="grid gap-1 flex-1 min-w-[12rem] text-[14px] text-mute">내 경기에서 불러오기 · FC온라인 닉네임
          <input className="min-h-11 rounded-md bg-stand2 border border-rule px-3 text-[16px] text-chalk" value={nick} onChange={(e) => setNick(e.target.value)} maxLength={30} autoComplete="off" />
        </label>
        <label className="grid gap-1 text-[14px] text-mute">경기 종류
          <select className="min-h-11 rounded-md bg-stand2 border border-rule px-2 text-chalk" value={type} onChange={(e) => setType(Number(e.target.value))}>
            <option value={50}>공식경기</option>
            <option value={52}>감독모드</option>
          </select>
        </label>
        <button className="btn pri min-h-11" disabled={busy}>{busy ? "불러오는 중" : "불러오기"}</button>
      </form>
      {pending && (
        <div className="mt-2 flex flex-wrap items-center gap-2" role="alert">
          <span>지금 짜 둔 스쿼드와 후보를 마지막 경기({when(pending.date)}) 선발로 바꿀까요?</span>
          <button type="button" className="btn pri min-h-11" onClick={() => done(pending)}>바꾸기</button>
          <button type="button" className="btn ghost min-h-11" onClick={() => { setPending(null); setMsg("바꾸지 않았어요."); }}>그대로 두기</button>
        </div>
      )}
      {msg && <p className="mt-2 text-[15px] text-mute" aria-live="polite">{msg}</p>}
    </div>
  );
}
