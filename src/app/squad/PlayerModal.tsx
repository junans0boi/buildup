"use client";

import { useEffect, useRef } from "react";
import { OVR_WEIGHTS, STAT_NAMES, type OvrPosition, type StatName } from "@/lib/ovr";
import { enhanceBonus, positionOvrAt } from "@/lib/player/ability";
import type { SquadCard } from "@/lib/squad/queries";
import { coachPatch, planFor, sameTrain, setCount, setMax, stepTrain, TRAIN_MODES, TRAIT_DESC, traitsFor, unlock11, usedSlots, type Setup, type TraitKind, type TrainMode } from "@/lib/squad/setup";
import { MAX_ADD, trainingSlots } from "@/lib/squad/training";
import { Basis, Face, facesOf, helperOf, HelperNote, lcls, LvBadge, LvGrid, NO_MGR, ovrOf, PrefSeg, rankerOf, TraitIcon, useCached, type Helper, type Member, type Pref } from "./ui";

/** 세팅 바꾸기. 함수로 주면 그 순간의 선수 값으로 계산한다(빠른 연속 클릭 대비). */
export type Patch = (p: Partial<Setup> | ((m: Member) => Partial<Setup>)) => void;
export type Tab = "stat" | "face" | "trait" | "gold" | "coach" | "train";
const TABS: [Tab, string][] = [["stat", "능력치"], ["face", "미페"], ["trait", "특성"], ["gold", "신규특성"], ["coach", "훈련코치"], ["train", "집중훈련"]];

interface Props {
  pref: Pref; setPref: (v: Pref) => void; m: Member; card: SquadCard; pos: OvrPosition; /** 적응도·팀컬러 보너스(SquadMaker extraOf) */ extra: number; tab: Tab; flash: string; lvOpen: boolean;
  setTab: (t: Tab) => void; toggleLv: () => void; setLv: (n: number) => void; patch: Patch; close: () => void;
}

export function PlayerModal(p: Props) {
  const { m, card, pos, tab } = p;
  const closeRef = useRef<HTMLButtonElement>(null);
  // 열 때 페이지가 스크롤되지 않게: 포커스는 스크롤 없이, 뒤 페이지는 잠근다
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  const ovr = ovrOf(card, m, pos, true, p.extra);
  return (
    <div className="modal-wrap open" role="dialog" aria-modal="true" aria-labelledby="mtitle" onClick={(e) => e.target === e.currentTarget && p.close()}>
      <div className="modal">
        <div className="mhead px-5 py-4 flex items-center gap-4 max-sm:px-3 max-sm:gap-2">
          <span className="w-16 h-16 shrink-0 rounded-lg bg-stand2 overflow-hidden"><Face spid={m.face ?? m.spid} className="w-full h-full object-contain object-bottom" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] text-mute"><span className={`pos ${lcls(pos)}`}>{pos}</span> 자리
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {card.classImg && <img src={card.classImg} alt={card.className ?? ""} className="inline h-4 align-[-2px] ml-1" />}</p>
            <h2 id="mtitle" className="text-[22px] font-extrabold leading-tight truncate">{card.name}</h2>
            <div className="mt-1 flex items-center gap-2">
              <LvBadge lv={m.lv} open={p.lvOpen} onToggle={p.toggleLv} />
              <span className="max-sm:hidden text-[15px] text-mute ml-1">급여 <b className="num text-chalk">{card.ability?.pay ?? "-"}</b></span>
            </div>
          </div>
          <div className="text-right"><p className="num text-[40px] max-sm:text-[32px] font-bold leading-none">{ovr ?? "-"}</p><p className="num text-[13px] text-mute font-bold">{pos} OVR{usedSlots(m.train) ? " (집훈)" : ""}</p></div>
          <button ref={closeRef} type="button" onClick={p.close} className="self-start xbtn" aria-label="닫기">×</button>
        </div>
        {p.lvOpen && <div className="bg-night px-5 pb-4 max-sm:px-3"><LvGrid lv={m.lv} onPick={p.setLv} /></div>}
        {p.flash && <p className="px-4 py-2 bg-amber/15 text-[15px]">{p.flash}</p>}
        <SlotBar m={m} card={card} pos={pos} setTab={p.setTab} />
        <div role="tablist" className="flex border-b border-rule px-3 overflow-x-auto shrink-0">
          {TABS.map(([t, l]) => <button type="button" role="tab" key={t} className="mtab" aria-selected={tab === t} onClick={() => p.setTab(t)}>{l}</button>)}
        </div>
        <div className="p-5 max-sm:p-4 overflow-y-auto overscroll-contain flex-1 min-h-0">
          {tab === "stat" && <StatTab m={m} card={card} pos={pos} />}
          {tab === "face" && <FaceTab m={m} patch={p.patch} />}
          {(tab === "trait" || tab === "gold") && <TraitTab kind={tab} m={m} card={card} pos={pos} patch={p.patch} pref={p.pref} setPref={p.setPref} />}
          {tab === "coach" && <CoachTab m={m} pos={pos} patch={p.patch} pref={p.pref} setPref={p.setPref} />}
          {tab === "train" && <TrainTab m={m} card={card} pos={pos} patch={p.patch} extra={p.extra} />}
        </div>
      </div>
    </div>
  );
}

function SlotBar({ m, card, pos, setTab }: { m: Member; card: SquadCard; pos: OvrPosition; setTab: (t: Tab) => void }) {
  const open = unlock11(m.lv), n = usedSlots(m.train);
  const gain = n ? (ovrOf(card, m, pos, true) ?? 0) - (ovrOf(card, m, pos, false) ?? 0) : 0;
  const chip = (key: string, tab: Tab, label: string, val: string | null, locked: boolean) => (
    <button key={key} type="button" onClick={() => setTab(tab)} className={`slotchip ${val ? "on" : ""} ${locked ? "lock" : ""}`} aria-disabled={locked || undefined}>
      <span className={`text-[12px] font-bold ${val ? "text-amber" : "text-mute"}`}>{label}</span>
      <span className="flex items-center gap-1.5 font-bold text-[14px] min-w-0">{val && !locked && <TraitIcon name={val} px={24} />}<span className="truncate">{locked ? "11강부터" : val || "비어 있음"}</span></span>
    </button>
  );
  return (
    <div className="px-4 py-3 bg-night border-b border-rule">
      <div className="flex items-baseline justify-between">
        <p className="font-bold text-[15px]">적용한 세팅 <span className="num text-mute">{setCount(m)}/{setMax(m.lv)}</span></p>
        <p className="max-sm:hidden text-[13px] text-mute">{open ? "11강 이상: 11강 특성 칸이 열려 있어요" : "11강이 되면 11강 특성 칸이 열려요"}</p>
      </div>
      <div className="mt-2 flex overflow-x-auto sm:grid sm:grid-cols-8 gap-1.5">
        {m.coach.map((v, i) => chip(`c${i}`, "coach", `훈련코치 ${i + 1}`, v, false))}
        {chip("c11", "coach", "11강 특성", m.c11, !open)}
        {chip("gold", "gold", "신규특성", m.gold, false)}
        {chip("trait", "trait", "특성", m.trait, false)}
        <button type="button" onClick={() => setTab("train")} className={`slotchip ${n ? "on" : ""}`}>
          <span className={`text-[12px] font-bold ${n ? "text-amber" : "text-mute"}`}>집중훈련</span>
          <span className="block font-bold text-[14px] num">{n}/{trainingSlots(m.lv)}칸{gain ? ` +${gain}` : ""}</span>
        </button>
      </div>
    </div>
  );
}

function StatTab({ m, card, pos }: { m: Member; card: SquadCard; pos: OvrPosition }) {
  const a = card.ability!, b = enhanceBonus(m.lv);
  const w = Object.entries(OVR_WEIGHTS[pos]) as [StatName, number][];
  const best = positionOvrAt(a.positionOvr, m.lv).filter((o) => o.position !== "SW").slice(0, 4);
  return (
    <div className="grid sm:grid-cols-[1fr_260px] gap-6">
      <div>
        <h3 className="font-bold">{pos} OVR에 들어가는 능력치 <Basis k="off" /></h3>
        <ul className="mt-2 space-y-1.5">
          {w.sort((x, y) => y[1] - x[1]).map(([k, v]) => {
            const t = m.train[k] ?? 0, val = a.stats[k] + b + t;
            return (
              <li key={k} className="grid grid-cols-[110px_1fr_64px_30px] items-center gap-2 text-[15px]">
                <span>{k}</span><span className="bar2"><i style={{ width: `${Math.max(0, Math.min(100, val - 60))}%` }} /></span>
                <span className="num text-right font-bold">{val}{t > 0 && <span className="text-amber text-[12px]"> +{t}</span>}</span>
                <span className="num text-right text-mute">{v}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-[15px] text-mute">오른쪽 숫자는 OVR 비중(100 중). {m.lv}강 보정 +{b}{usedSlots(m.train) ? "과 적용한 집중훈련" : ""}이 들어간 값이에요.</p>
      </div>
      <div>
        <h3 className="font-bold">포지션별 OVR <span className="num text-mute font-semibold">({m.lv}강)</span></h3>
        <ul className="mt-2 divide-y divide-rule">
          {best.map((o) => <li key={o.position} className={`py-2 flex justify-between ${o.position === pos ? "font-bold" : ""}`}><span>{o.position}{o.position === pos ? " (지금 자리)" : ""}</span><span className="num">{o.ovr}</span></li>)}
        </ul>
      </div>
    </div>
  );
}

function FaceTab({ m, patch }: { m: Member; patch: Patch }) {
  const list = useCached(m.spid, facesOf);
  const cur = m.face ?? m.spid;
  return (
    <>
      <p>이 선수가 다른 시즌 카드에서 가졌던 얼굴로 바꿔요. <b>능력치는 그대로</b>예요.</p>
      {!list ? <p className="mt-4 text-mute">불러오는 중이에요.</p> : (
        <div className="mt-4 grid grid-cols-4 sm:grid-cols-8 gap-2">
          {list.map((f) => (
            <button type="button" key={f.spid} className="face-pick" aria-pressed={cur === f.spid} aria-label={`${f.className ?? ""} 얼굴`} onClick={() => patch({ face: f.spid === m.spid ? null : f.spid })}>
              <Face spid={f.spid} /><span>{f.className ?? ""}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** 순위 한 줄: 번호, 아이콘·이름·설명, 비율 막대, 버튼. */
const RankRow = ({ i, t, pct, right, dim }: { i: number; t: string; pct: number; right: React.ReactNode; dim?: boolean }) => (
  <li className={`${dim ? "opacity-50" : ""} py-2.5 grid grid-cols-[24px_minmax(0,1fr)_auto] sm:grid-cols-[24px_minmax(0,1fr)_120px_auto] items-center gap-x-3 gap-y-1`}>
    <span className="num font-bold text-mute text-center">{i + 1}</span>
    <div className="min-w-0"><p className="font-bold flex items-center gap-2"><TraitIcon name={t} px={26} /><span className="truncate">{t}</span></p>{TRAIT_DESC[t] && <p className="text-[15px] text-mute">{TRAIT_DESC[t][0]}</p>}</div>
    <span className="max-sm:col-start-2 flex items-center gap-2"><span className="bar2 flex-1 min-w-[60px]"><i style={{ width: `${pct}%` }} /></span><b className="num w-[42px] text-right">{pct}%</b></span>
    <span className="max-sm:col-start-3 max-sm:row-start-1 text-right">{right}</span>
  </li>
);
const pctOf = (ratio: number) => Math.round(ratio * 1000) / 10;
const Box = ({ children }: { children: React.ReactNode }) => <p className="mt-2 p-3 rounded-lg bg-stand2 text-[15px]">{children}</p>;
/** 코치헬퍼 결과를 기다렸다가 보여 준다. 실패면 직접 고르기만 남긴다(값을 지어내지 않는다). */
function WithHelper({ h, children }: { h: Helper | null; children: (h: Extract<Helper, { ok: true }>) => React.ReactNode }) {
  if (!h) return <p className="mt-2 text-mute">넥슨 코치헬퍼에서 받는 중이에요.</p>;
  if (!h.ok) return <Box>{h.reason} 아래에서 직접 골라 주세요.</Box>;
  return <>{children(h)}</>;
}

function TraitTab({ kind, m, card, pos, patch, pref, setPref }: { kind: "trait" | "gold"; m: Member; card: SquadCard; pos: OvrPosition; patch: Patch; pref: Pref; setPref: (v: Pref) => void }) {
  const own = card.ability!.traits, cur = m[kind], label = kind === "gold" ? "신규특성" : "특성";
  const ranker = useCached(`${pos}|mgr`, rankerOf);
  const helper = useCached(pref === "pub" ? `${pos}|${m.spid}` : "", helperOf);
  const btn = (t: string) => own.includes(t) ? <span className="tag own">이미 있음</span>
    : cur === t ? <button type="button" className="abtn on" onClick={() => patch({ [kind]: null })}>적용됨 ✕</button>
    : <button type="button" className="abtn" onClick={() => patch({ [kind]: t })}>적용</button>;
  const row = (t: string) => (
    <li key={t} className="py-2.5 flex items-center gap-3">
      <TraitIcon name={t} />
      <div className="min-w-0 flex-1"><p className="font-bold">{t}</p>{TRAIT_DESC[t] && <p className="text-[15px] text-mute">{TRAIT_DESC[t][0]} {TRAIT_DESC[t][1]}</p>}</div>
      {btn(t)}
    </li>
  );
  return (
    <>
      <PrefSeg v={pref} set={setPref} />
      <section className="mt-4">
        {pref === "pub" ? (
          <>
            <h3 className="font-bold">{pos} {kind === "gold" ? "8강 획득(신규특성)" : "5강 획득(특성)"} 순위 <Basis k="off" /></h3>
            <WithHelper h={helper}>{(h) => {
              const list = kind === "gold" ? h.data.t8 : h.data.t5;
              return list.length === 0 ? <Box>넥슨 코치헬퍼에 이 자리 {label} 데이터가 없어요. 아래에서 직접 골라 주세요.</Box> : (
                <>
                  <ol className="mt-1 divide-y divide-rule">{list.map((r, i) => <RankRow key={r.name} i={i} t={r.name} pct={pctOf(r.ratio)} right={btn(r.name)} dim={own.includes(r.name)} />)}</ol>
                  <HelperNote h={h} />
                </>
              );
            }}</WithHelper>
          </>
        ) : kind === "gold" ? (
          <><h3 className="font-bold">감독모드 신규특성 <Basis k="none" /></h3><Box>{NO_MGR}</Box></>
        ) : (
          <>
            <h3 className="font-bold">감독모드 랭커가 {pos}에 쓴 카드가 가진 특성 <Basis k="agg" /></h3>
            {!ranker ? <p className="mt-2 text-mute">불러오는 중이에요.</p> : ranker.total === 0 ? <Box>감독모드 랭커 데이터를 아직 모으지 못했어요. 특성은 아래에서 직접 골라 주세요.</Box> : (
              <>
                <ol className="mt-1 divide-y divide-rule">
                  {ranker.traits.map((r, i) => <RankRow key={r.trait} i={i} t={r.trait} pct={Math.round((r.n / ranker.total) * 100)} right={btn(r.trait)} dim={own.includes(r.trait)} />)}
                </ol>
                <p className="mt-1 text-[15px] text-mute">감독모드 랭커가 {pos}에 쓴 카드 {ranker.total}장이 원래 가진 특성을 센 비율이에요. 랭커가 직접 고른 특성 순위와는 달라요.</p>
              </>
            )}
          </>
        )}
      </section>
      <section className="mt-5">
        <h3 className="font-bold">{label} 전체에서 고르기</h3>
        <p className="mt-1 text-[15px] text-mute">강화와 상관없이 언제든 고를 수 있어요. 설명은 게임 안 문구와 대조 중인 초안이에요.</p>
        <ul className="mt-1 divide-y divide-rule">{traitsFor(kind as TraitKind, pos).map((t) => row(t.name))}</ul>
      </section>
      {kind === "trait" && (
        <section className="mt-5 pt-4 border-t border-rule">
          <p className="font-bold">이 카드가 원래 가진 특성 <Basis k="off" /></p>
          <ul className="mt-2 flex flex-wrap gap-1.5">{own.map((t) => <li key={t} className="pl-1 pr-2.5 py-1 rounded-md border border-rule text-[15px] inline-flex items-center gap-1.5" title={TRAIT_DESC[t]?.[0]}><TraitIcon name={t} px={26} />{t}</li>)}</ul>
        </section>
      )}
    </>
  );
}

function CoachTab({ m, pos, patch, pref, setPref }: { m: Member; pos: OvrPosition; patch: Patch; pref: Pref; setPref: (v: Pref) => void }) {
  const open = unlock11(m.lv), free = m.coach.indexOf(null);
  const helper = useCached(pref === "pub" ? `${pos}|${m.spid}` : "", helperOf);
  const setCoach = (i: number, v: string | null) => patch((cur) => coachPatch(cur, cur.coach.map((x, j) => (j === i ? v : x))));
  // 11강 칸에 있던 코치를 3칸에 넣으면 11강 칸은 coachPatch가 비운다
  const addCoach = (v: string) => patch((cur) => { const k = cur.coach.indexOf(null); return k < 0 || cur.coach.includes(v) ? {} : coachPatch(cur, cur.coach.map((x, j) => (j === k ? v : x))); });
  const coachBtn = (t: string) => m.coach.includes(t) ? <button type="button" className="abtn on" onClick={() => setCoach(m.coach.indexOf(t), null)}>적용됨 ✕</button>
    : free >= 0 ? <button type="button" className="abtn" onClick={() => addCoach(t)}>적용</button> : <span className="text-[13px] text-mute">3칸 가득</span>;
  const c11Btn = (t: string) => !open ? null : m.coach.includes(t) ? <span className="text-[13px] text-mute">3칸에 있음</span>
    : m.c11 === t ? <button type="button" className="abtn on" onClick={() => patch({ c11: null })}>적용됨 ✕</button> : <button type="button" className="abtn" onClick={() => patch({ c11: t })}>적용</button>;
  const cell = (v: string | null, i: number) => {
    const lock = i === 3 && !open;
    return (
      <div key={i} className={`p-2.5 border min-h-[64px] ${v ? "rounded-lg border-amber bg-stand2" : "rounded-lg border-dashed border-rule"} ${lock ? "opacity-50" : ""}`}>
        <p className="text-[12px] font-bold text-mute">{i === 3 ? "11강 특성" : `${i + 1}칸`}</p>
        {lock ? <p className="font-bold text-mute">11강부터</p> : v ? (
          <p className="font-bold flex justify-between items-center gap-1">
            <span className="flex items-center gap-1.5 min-w-0"><TraitIcon name={v} px={26} /><span className="truncate">{v}</span></span>
            <button type="button" aria-label={`${v} 빼기`} className="text-mute" onClick={() => (i === 3 ? patch({ c11: null }) : setCoach(i, null))}>✕</button>
          </p>
        ) : <p className="text-mute">비어 있음</p>}
      </div>
    );
  };
  return (
    <>
      <PrefSeg v={pref} set={setPref} />
      <h3 className="mt-4 font-bold">지금 끼운 훈련코치</h3>
      <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">{m.coach.map((v, i) => cell(v, i))}{cell(m.c11, 3)}</div>
      {pref === "mgr" ? (
        <><h3 className="mt-5 font-bold">감독모드 훈련코치·11강 특성 <Basis k="none" /></h3><Box>{NO_MGR}</Box></>
      ) : (
        <WithHelper h={helper}>{(h) => (
          <>
            <h3 className="mt-5 font-bold">{pos} 훈련코치 3개 조합 순위 <Basis k="off" /></h3>
            {h.data.combos.length === 0 ? <Box>넥슨 코치헬퍼에 이 자리 조합 데이터가 없어요.</Box> : (
              <ol className="mt-1 divide-y divide-rule">
                {h.data.combos.map((c, i) => {
                  const on = c.names.every((t) => m.coach.includes(t));
                  return (
                    <li key={i} className="py-2.5 grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
                      <span className="num font-bold text-mute text-center">{c.rank}</span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap gap-x-3 gap-y-1">{c.names.map((t) => <span key={t} className="inline-flex items-center gap-1.5 font-bold text-[15px]"><TraitIcon name={t} px={24} />{t}</span>)}</p>
                        <span className="mt-1 flex items-center gap-2 max-w-[220px]"><span className="bar2 flex-1"><i style={{ width: `${pctOf(c.ratio)}%` }} /></span><b className="num">{pctOf(c.ratio)}%</b></span>
                      </div>
                      {on ? <span className="tag own">적용됨</span> : <button type="button" className="abtn" onClick={() => patch((cur) => coachPatch(cur, [...c.names.slice(0, 3), null, null, null].slice(0, 3)))}>이 조합 적용</button>}
                    </li>
                  );
                })}
              </ol>
            )}
            {h.data.coaches.length > 0 && (
              <>
                <h3 className="mt-5 font-bold">{pos} 훈련코치 하나씩 순위 <Basis k="off" /></h3>
                <ol className="mt-1 divide-y divide-rule">{h.data.coaches.map((r, i) => <RankRow key={r.name} i={i} t={r.name} pct={pctOf(r.ratio)} right={coachBtn(r.name)} />)}</ol>
              </>
            )}
            <h3 className="mt-5 font-bold">{pos} 11강 획득(11강 특성) 순위 <Basis k="off" />{!open && <span className="tag lock ml-1">11강부터</span>}</h3>
            {h.data.t11.length === 0 ? <Box>넥슨 코치헬퍼에 11강 특성 데이터가 없어요.</Box>
              : <ol className="mt-1 divide-y divide-rule">{h.data.t11.map((r, i) => <RankRow key={r.name} i={i} t={r.name} pct={pctOf(r.ratio)} right={c11Btn(r.name)} dim={m.coach.includes(r.name)} />)}</ol>}
            <HelperNote h={h} />
          </>
        )}</WithHelper>
      )}
      <h3 className="mt-5 font-bold">훈련코치 전체에서 고르기</h3>
      <p className="mt-1 text-[15px] text-mute">3칸은 강화와 상관없이 고를 수 있어요. 11강 특성은 11강부터, 3칸에 없는 코치 중 하나만 넣어요. 11강 특성에 있는 코치를 3칸에 넣으면 11강 특성은 비워요.</p>
      <ul className="mt-1 divide-y divide-rule">
        {traitsFor("coach", pos).map(({ name: t }) => {
          const inMain = m.coach.includes(t), in11 = m.c11 === t;
          return (
            <li key={t} className="py-2.5 flex flex-wrap items-center gap-3">
              <TraitIcon name={t} />
              <div className="min-w-0 flex-1"><p className="font-bold">{t}</p>{TRAIT_DESC[t] && <p className="text-[15px] text-mute">{TRAIT_DESC[t][0]} {TRAIT_DESC[t][1]}</p>}</div>
              <span className="flex gap-1.5">
                {inMain ? <button type="button" className="abtn on" onClick={() => setCoach(m.coach.indexOf(t), null)}>적용됨 ✕</button>
                  : free >= 0 ? <button type="button" className="abtn" onClick={() => addCoach(t)}>{in11 ? "3칸으로" : "추가"}</button> : <span className="text-[13px] text-mute self-center">3칸 가득</span>}
                {open && !inMain && (in11 ? <button type="button" className="abtn on" onClick={() => patch({ c11: null })}>11강 특성 ✕</button>
                  : <button type="button" className="abtn" onClick={() => patch({ c11: t })}>11강 특성에</button>)}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function TrainTab({ m, card, pos, patch, extra }: { m: Member; card: SquadCard; pos: OvrPosition; patch: Patch; extra: number }) {
  const a = card.ability!, b = enhanceBonus(m.lv), n = usedSlots(m.train), max = trainingSlots(m.lv);
  const w = OVR_WEIGHTS[pos] as Partial<Record<StatName, number>>;
  const plans = Object.fromEntries((Object.keys(TRAIN_MODES) as TrainMode[]).map((k) => [k, planFor(pos, m.lv, k)])) as Record<TrainMode, Setup["train"]>;
  const at = (train: Setup["train"]) => ovrOf(card, { ...m, train }, pos, true, extra) ?? 0;
  const base = at({}), now = at(m.train);
  const matched = (Object.keys(plans) as TrainMode[]).find((k) => sameTrain(plans[k], m.train));
  const posStats = (Object.keys(w) as StatName[]).sort((x, y) => (w[y] ?? 0) - (w[x] ?? 0));
  const others = STAT_NAMES.filter((k) => !(k in w) && a.stats[k] !== undefined);
  const row = (k: StatName) => {
    const t = m.train[k] ?? 0, v = a.stats[k] + b, canUp = t < MAX_ADD && (t > 0 || n < max);
    return (
      <tr key={k} className={t ? "trow-on" : ""}>
        <td className={`py-1 ${t ? "font-bold" : ""}`}>{k}</td><td className="num text-right text-mute">{w[k] ?? "-"}</td><td className="num text-right">{v}</td>
        <td className="py-1 text-right whitespace-nowrap">
          <button type="button" className="pm" aria-label={`${k} 내리기`} disabled={!t} onClick={() => patch({ train: stepTrain(m.train, k, -1, m.lv) })}>−</button>
          <span className={`num inline-block w-8 text-center font-bold ${t ? "text-amber" : "text-mute"}`}>{t ? `+${t}` : "0"}</span>
          <button type="button" className="pm" aria-label={`${k} 올리기`} disabled={!canUp} onClick={() => patch({ train: stepTrain(m.train, k, 1, m.lv) })}>+</button>
        </td>
        <td className={`num text-right ${t ? "font-bold" : ""}`}>{v + t}</td>
      </tr>
    );
  };
  return (
    <>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="집중훈련 기준">
        {(Object.keys(TRAIN_MODES) as TrainMode[]).map((k) => (
          <button type="button" key={k} className="modecard" aria-pressed={matched === k} onClick={() => patch({ train: plans[k] })}>
            <p className="font-bold">{TRAIN_MODES[k].name}</p>
            <p className="num mt-1"><span className="text-mute">{base} →</span> <span className={`text-[26px] font-bold ${at(plans[k]) > base ? "text-amber" : ""}`}>{at(plans[k])}</span></p>
            <p className="max-sm:hidden text-[13px] text-mute mt-0.5">{matched === k ? "적용됨" : "누르면 적용"}</p>
          </button>
        ))}
        <div className="modecard" aria-pressed={!matched && n > 0}>
          <p className="font-bold">수동</p>
          <p className="num mt-1"><span className="text-mute">{base} →</span> <span className={`text-[26px] font-bold ${now > base ? "text-amber" : ""}`}>{now}</span></p>
          <p className="max-sm:hidden text-[13px] text-mute mt-0.5">{!matched && n ? "직접 넣은 값" : "아래 표에서 +/−"}</p>
        </div>
      </div>
      <p className="mt-3 text-[15px]">{matched ? TRAIN_MODES[matched].why : n ? "직접 고른 배분이에요. 위 기준 버튼을 누르면 그 배분으로 바뀌어요." : "위 기준 중 하나를 누르거나, 아래 표에서 직접 +/−로 넣으세요."} <Basis k="un" /></p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-night">
        <p className="font-bold">{pos} OVR <span className="num text-[22px]">{base}</span> → <span className="num text-[26px] text-amber">{now}</span></p>
        <p className="num"><b>{n}</b><span className="text-mute">/{max}칸</span> <span className="text-mute ml-2">한 능력치 +{MAX_ADD}까지</span></p>
        <button type="button" className="min-h-[40px] px-3 rounded-lg border border-[#3A4A61] font-bold text-[15px] disabled:opacity-40" disabled={!n} onClick={() => patch({ train: {} })}>비우기</button>
      </div>
      <table className="mt-3 w-full text-[15px]">
        <thead className="text-mute text-left"><tr><th className="font-semibold pb-1">능력치</th><th className="font-semibold pb-1 text-right">OVR 비중</th><th className="font-semibold pb-1 text-right">{m.lv}강</th><th className="font-semibold pb-1 text-right">훈련</th><th className="font-semibold pb-1 text-right">결과</th></tr></thead>
        <tbody className="divide-y divide-rule">{posStats.map(row)}</tbody>
      </table>
      <details className="mt-2" open={others.some((k) => m.train[k]) || undefined}>
        <summary className="cursor-pointer font-semibold">OVR에 안 들어가는 능력치 ({others.length}개)</summary>
        <table className="mt-2 w-full text-[15px]"><tbody className="divide-y divide-rule">{others.map(row)}</tbody></table>
      </details>
      <p className="mt-3 text-[15px] text-mute">{m.lv >= 11 ? "11강 이상이라 6칸" : "10강 이하라 5칸"}, 한 능력치에 +2까지예요. 칸을 다 쓰면 + 버튼이 잠겨요. 강화를 낮추면 OVR 비중이 낮은 칸부터 빠져요. 감독모드·공식경기 기준은 빌드업이 정한 규칙이에요.</p>
    </>
  );
}
