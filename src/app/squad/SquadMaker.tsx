"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { LOADING, priceKey, PriceSource, usePrices } from "@/components/Price";
import { bigNum } from "@/lib/format";
import type { OvrPosition } from "@/lib/ovr";
import type { PriceView } from "@/lib/price/actions";
import type { SquadCard } from "@/lib/squad/queries";
import { blankSetup, enforce, planFor, setCount, setMax, unlock11, usedSlots, type Setup, type TrainMode } from "@/lib/squad/setup";
import { communityHref, FORMATIONS, PAY_CAP, squadHref, type Placed, type Squad } from "@/lib/squad/squad";
import { trainingSlots } from "@/lib/squad/training";
import { cardOf } from "./actions";
import { PickModal } from "./PickModal";
import { PlayerModal, type Tab } from "./PlayerModal";
import { Basis, Face, gcls, lcls, LvBadge, LvGrid, ovrOf, short, TraitIcon, type Member } from "./ui";

const SETUPS_KEY = "buildup.squad.setups";
const BENCH_KEY = "buildup.squad.bench";
const BENCH = 7;

interface Props { formation: string; players: (Placed | null)[]; cards: Record<number, SquadCard> }

/** 세팅·후보는 이 브라우저(localStorage)에만 있어서, 서버 화면과 어긋나지 않게 브라우저에서만 그린다. */
export function SquadMaker(props: Props) {
  const client = useSyncExternalStore(() => () => {}, () => true, () => false);
  return client ? <Maker {...props} /> : <div className="sqm tool min-h-[70vh]"><p className="max-w-page mx-auto px-5 py-10 text-white/70">불러오는 중이에요.</p></div>;
}

const read = <T,>(k: string, fallback: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? "null") as T) ?? fallback; } catch { return fallback; } };
const toMember = (p: Placed, saved: Record<number, Setup>): Member => ({ ...blankSetup(), ...saved[p.spid], spid: p.spid, lv: p.lv });

type Where = "xi" | "bench";
type Modal = { kind: "player"; i: number; tab: Tab } | { kind: "pick"; where: Where; i: number } | null;
/** 피치 위 표시 위치. FORMATIONS의 y(5~89)를 카드가 잘리지 않게 줄인다. */
const disp = (y: number) => 8 + y * 0.92;

function Maker(props: Props) {
  const [formation, setFormation] = useState(props.formation);
  const [players, setPlayers] = useState<(Member | null)[]>(() => { const s = read<Record<number, Setup>>(SETUPS_KEY, {}); return props.players.map((p) => (p ? toMember(p, s) : null)); });
  const [bench, setBench] = useState<(Member | null)[]>(() => { const b = read<(Placed | null)[]>(BENCH_KEY, []); return Array.from({ length: BENCH }, (_, i) => (b[i] ? toMember(b[i]!, {}) : null)); });
  const [cards, setCards] = useState<Record<number, SquadCard>>(props.cards);
  const [sel, setSel] = useState<number | null>(null);
  const [lvOpen, setLvOpen] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [flash, setFlash] = useState("");
  const [show, setShow] = useState({ lv: true, pay: true, price: true, set: true, tr: true });
  const [copied, setCopied] = useState(false);
  const slots = FORMATIONS[formation];
  // 시세는 선발 11명만 받는다(구단가치 합계도 선발 기준)
  const prices = usePrices(players.flatMap((m) => (m ? [[m.spid, m.lv] as [number, number]] : [])));
  const priceOf = (m: Member): PriceView => prices[priceKey(m.spid, m.lv)] ?? LOADING;

  const closeModal = () => { setModal(null); setFlash(""); setLvOpen(false); };

  // 주소에는 포메이션·선수·강화(공유용), 브라우저에는 선수별 세팅과 후보
  useEffect(() => {
    const sq: Squad = { formation, players: players.map((m) => (m ? { spid: m.spid, lv: m.lv } : null)) };
    history.replaceState(null, "", squadHref(sq));
    const saved = read<Record<number, Setup>>(SETUPS_KEY, {});
    for (const m of players) if (m) { const { spid, lv: _lv, ...s } = m; void _lv; saved[spid] = s; }
    localStorage.setItem(SETUPS_KEY, JSON.stringify(saved));
  }, [formation, players]);
  useEffect(() => { localStorage.setItem(BENCH_KEY, JSON.stringify(bench.map((m) => (m ? { spid: m.spid, lv: m.lv } : null)))); }, [bench]);
  // 후보 카드는 서버가 모르므로 처음에 따로 불러온다
  useEffect(() => {
    let on = true;
    const need = bench.filter((m): m is Member => !!m && !cards[m.spid]).map((m) => m.spid);
    Promise.all(need.map(cardOf)).then((cs) => on && cs.length && setCards((c) => ({ ...c, ...Object.fromEntries(cs.filter(Boolean).map((x) => [x!.spid, x!])) })));
    return () => { on = false; };
  }, [bench, cards]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key !== "Escape") return; if (modal) closeModal(); else { setSel(null); setLvOpen(false); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const posOf = (i: number) => slots[i].pos;
  const ovr = (i: number) => { const m = players[i]; return m ? ovrOf(cards[m.spid], m, posOf(i), show.tr) : null; };
  const payUsed = players.reduce((s, m) => s + (m ? cards[m.spid]?.ability?.pay ?? 0 : 0), 0);
  const left = PAY_CAP - payUsed;
  const empty = slots.map((s, i) => ({ s, i })).filter(({ i }) => !players[i]);
  const filled = slots.map((s, i) => ({ s, i, o: ovr(i) })).filter((x): x is { s: (typeof slots)[number]; i: number; o: number } => x.o !== null);
  const avg = filled.length ? (filled.reduce((a, x) => a + x.o, 0) / filled.length).toFixed(1) : "-";
  const lineAvg = (k: string) => { const v = filled.filter((x) => lcls(x.s.pos) === k).map((x) => x.o); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  const placed = players.filter((m): m is Member => !!m);
  const priced = placed.map(priceOf);
  const value = priced.reduce((a, v) => a + (v.price ?? 0), 0);
  const noPrice = placed.filter((m) => priceOf(m).price === null);
  const trained = players.filter((m) => m && usedSlots(m.train)).length;
  const noTrain = filled.filter((x) => !usedSlots(players[x.i]!.train));

  const setMember = (i: number, fn: (m: Member) => Member) => setPlayers((ps) => ps.map((m, j) => (j === i && m ? fn(m) : m)));
  const setLv = (i: number, n: number) => {
    const m = players[i];
    if (!m) return;
    const r = enforce(m, n, posOf(i));
    setMember(i, (x) => ({ ...x, ...r.setup, lv: n }));
    setLvOpen(false);
    setFlash(r.notes.join(", "));
  };
  const openPlayer = (i: number, tab: Tab) => { setSel(i); setLvOpen(false); setFlash(""); setModal({ kind: "player", i, tab }); };
  const bulk = (mode: TrainMode | "clear") => setPlayers((ps) => ps.map((m, i) => (m ? { ...m, train: mode === "clear" ? {} : planFor(posOf(i), m.lv, mode) } : m)));
  const changeFormation = (f: string) => { setFormation(f); setSel(null); setPlayers((ps) => FORMATIONS[f].map((_, i) => ps[i] ?? null)); };
  const reset = () => { if (confirm("스쿼드, 세팅, 후보를 모두 비울까요?")) { setPlayers(slots.map(() => null)); setBench(Array(BENCH).fill(null)); setSel(null); } };
  const community = communityHref({ formation, players: players.map((m) => (m ? { spid: m.spid, lv: m.lv } : null)) });
  const taken = new Set([...players, ...bench].filter((m): m is Member => !!m).map((m) => m.spid));

  const selM = sel !== null ? players[sel] : null;
  const selCard = selM ? cards[selM.spid] : undefined;

  return (
    <div className="sqm tool">
      <div className="max-w-page mx-auto px-5 pt-4 pb-10">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <h1 className="text-[24px] font-black tracking-tight">스쿼드메이커</h1>
          <label htmlFor="formation" className="sr-only">포메이션</label>
          <select id="formation" value={formation} onChange={(e) => changeFormation(e.target.value)} className="h-10 pl-3 pr-8 bg-navy-2 border border-white/20 font-bold num">
            {Object.keys(FORMATIONS).map((f) => <option key={f}>{f}</option>)}
          </select>
          <div className="flex items-center gap-2 lg:ml-auto max-sm:w-full max-sm:overflow-x-auto">
            <button type="button" className="tbtn" onClick={() => navigator.clipboard?.writeText(location.href).then(() => setCopied(true))}>{copied ? "복사했어요" : "주소 복사"}</button>
            {community && <Link href={community} className="tbtn">커뮤니티 공유</Link>}
            <button type="button" className="tbtn text-white/70" onClick={reset}>초기화</button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[15px]">
          <span className="font-bold text-white/70 max-sm:hidden">카드에 보기</span>
          {([["lv", "강화"], ["pay", "급여"], ["price", "시세"], ["set", "세팅"], ["tr", "집중훈련 반영 OVR"]] as const).map(([k, l]) => (
            <button type="button" key={k} className={`tbtn !h-9 ${show[k] ? "on" : ""}`} aria-pressed={show[k]} onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}>{l}</button>
          ))}
          <span className="flex items-center gap-2 lg:ml-auto">
            <label htmlFor="bulk" className="font-bold text-white/70">집중훈련 한 번에</label>
            <select id="bulk" value="" onChange={(e) => e.target.value && bulk(e.target.value as TrainMode | "clear")} className="h-9 pl-2 pr-7 bg-navy-2 border border-white/20 font-bold">
              <option value="">선수 전체에 적용…</option><option value="ovr">OVR 집중</option><option value="mgr">감독모드 집중</option><option value="pub">공식경기 집중</option><option value="clear">모두 비우기</option>
            </select>
          </span>
        </div>

        <div className="mt-4 grid lg:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
          <section aria-label="내 스쿼드" className="frame p-3 sm:p-4 min-w-0">
            <p className="sm:hidden mb-2 flex justify-between text-[15px] font-bold">
              <span>급여 <span className="num">{payUsed}</span><span className="text-white/55 num">/{PAY_CAP}</span> <span className="text-white/55">남은 <span className="num">{left}</span></span></span>
              <span>평균 OVR <span className="num">{avg}</span></span>
            </p>
            <div className="pitch3 h-[820px] max-sm:h-[560px]">
              <span className="box t" /><span className="box b" />
              {slots.map((s, i) => {
                const m = players[i], c = m ? cards[m.spid] : undefined, style = { left: `${s.x}%`, top: `${disp(s.y)}%` };
                if (!m) return (
                  <button type="button" key={i} style={style} className={`pc empty ${lcls(s.pos)}`} aria-label={`${s.pos} 빈 자리, 선수 고르기`} onClick={() => { setSel(null); setModal({ kind: "pick", where: "xi", i }); }}>
                    <span className="cd"><span className="p">{s.pos}</span><span className="plus">+</span></span>
                  </button>
                );
                const o = ovr(i), n = usedSlots(m.train);
                return (
                  <button type="button" key={i} style={style} className={`pc ${gcls(m.lv)} ${lcls(s.pos)} ${sel === i ? "sel" : ""}`}
                    aria-label={`${s.pos} ${c?.name ?? ""} ${m.lv}강 OVR ${o ?? "-"}, 세팅 ${setCount(m)}개, 집중훈련 ${n}칸`} aria-expanded={sel === i}
                    onClick={() => { setSel(sel === i ? null : i); setLvOpen(false); setFlash(""); }}>
                    <span className="cd">
                      <span className="o">{o ?? "-"}</span><span className="p">{s.pos}</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {c?.classImg && <img className="ci" src={c.classImg} alt={c.className ?? ""} />}
                      <Face spid={m.face ?? m.spid} className="face" /><span className="nm">{short(c?.name ?? "")}</span>
                    </span>
                    <span className="chips">
                      {show.lv && <span className={`lv gb ${gcls(m.lv)}`}>{m.lv}</span>}
                      {show.pay && <span className="pay">{c?.ability?.pay ?? "-"}</span>}
                      {show.set && setCount(m) > 0 && <span className="st" title={`세팅 ${setCount(m)}/${setMax(m.lv)}`}>{setCount(m)}/{setMax(m.lv)}</span>}
                      {n > 0 && <span className="tr" title={`집중훈련 ${n}칸`}>집{n}</span>}
                      {show.price && (() => { const v = priceOf(m); return <span className={`pr ${v.price === null ? "no" : ""}`} title={v.price === null ? `시세 없음: ${v.reason}` : `${m.lv}강 시세 ${bigNum(v.price)} BP`}>{v.price === null ? (v === LOADING ? "…" : "시세 없음") : bigNum(v.price)}</span>; })()}
                    </span>
                  </button>
                );
              })}
              {sel !== null && selM && selCard && (
                <Pop m={selM} card={selCard} price={priceOf(selM)} pos={posOf(sel)} x={slots[sel].x} y={disp(slots[sel].y)} ovr={ovr(sel)} lvOpen={lvOpen} flash={flash}
                  toggleLv={() => setLvOpen((v) => !v)} setLv={(n) => setLv(sel, n)} open={(t) => openPlayer(sel, t)}
                  swap={() => setModal({ kind: "pick", where: "xi", i: sel })} remove={() => { setPlayers((ps) => ps.map((m, j) => (j === sel ? null : m))); setSel(null); }} close={() => setSel(null)} />
              )}
            </div>
            <section className="mt-3" aria-label="후보">
              <div className="flex items-baseline justify-between"><h2 className="font-bold">후보 <span className="num text-white/60">{bench.filter(Boolean).length}/{BENCH}</span></h2><p className="text-[15px] text-white/60">후보는 급여 합계에 넣지 않아요.</p></div>
              <div className="mt-2 grid grid-cols-7 gap-2 max-sm:gap-1">
                {bench.map((m, i) => {
                  const c = m ? cards[m.spid] : undefined, a = c?.ability;
                  return m ? (
                    <button type="button" key={i} className="bslot3 f" aria-label={`후보 ${c?.name ?? ""}, 바꾸기`} onClick={() => setModal({ kind: "pick", where: "bench", i })}>
                      <b>{(a?.position && ovrOf(c, m, a.position as OvrPosition, false)) ?? "-"}</b><Face spid={m.spid} /><em>{short(c?.name ?? "")}</em>
                    </button>
                  ) : <button type="button" key={i} className="bslot3" aria-label={`후보 ${i + 1} 빈 자리`} onClick={() => setModal({ kind: "pick", where: "bench", i })}>+</button>;
                })}
              </div>
            </section>
          </section>

          <aside className="grid gap-3 max-lg:grid-cols-2 max-sm:grid-cols-1">
            <div className="side-card">
              <h3>급여 <Basis k="off" /></h3>
              <p className="mt-1 num"><span className="text-[30px] font-bold">{payUsed}</span> <span className="text-white/55 text-[18px]">/ {PAY_CAP}</span></p>
              <span className={`lbar ${left < empty.length * 20 ? "warn" : ""} block mt-1`}><i style={{ width: `${Math.min(100, (payUsed / PAY_CAP) * 100)}%` }} /></span>
              <p className="mt-1.5 text-[15px] text-white/70">남은 <b className="num text-white">{left}</b>{empty.length > 0 && <>, 빈 자리 {empty.length}곳에 평균 <b className="num text-white">{Math.floor(left / empty.length)}</b></>}</p>
            </div>
            <div className="side-card">
              <h3>평균 OVR {show.tr && trained ? <span className="basis un">집중훈련 {trained}명 반영</span> : <Basis k="off" />}</h3>
              <p className="mt-1 num text-[30px] font-bold leading-tight">{avg}</p>
              <dl className="mt-2 space-y-1.5">
                {(["fw", "mf", "df", "gk"] as const).map((k) => { const v = lineAvg(k); return (
                  <div key={k} className="grid grid-cols-[30px_1fr_36px] items-center gap-2">
                    <dt className={`num text-[13px] font-bold ${k}`} style={{ color: "var(--pcol)" }}>{k.toUpperCase()}</dt>
                    <dd className="lbar sky"><i style={{ width: `${v ? Math.max(0, (v - 100) * 2.5) : 0}%` }} /></dd>
                    <dd className="num text-right font-bold">{v ?? "-"}</dd>
                  </div>); })}
              </dl>
            </div>
            <div className="side-card">
              <h3>구단가치 <span className="text-white/55 font-normal">선발 {placed.length}명</span></h3>
              <p className="mt-1 num text-[30px] font-bold leading-tight">{placed.length - noPrice.length > 0 ? bigNum(value) : "-"} <span className="text-white/55 text-[18px]">BP</span></p>
              {noPrice.length > 0 && (
                <ul className="mt-1.5 text-[14px] text-white/70 space-y-0.5">
                  <li className="font-bold text-white/85">{noPrice.length}명은 시세 없음{placed.length - noPrice.length > 0 ? "이라 합계에서 빠졌어요" : ""}</li>
                  {noPrice.slice(0, 4).map((m) => { const v = priceOf(m); return <li key={m.spid}>{short(cards[m.spid]?.name ?? "")} {m.lv}강: {v.price === null ? v.reason : ""}</li>; })}
                  {noPrice.length > 4 && <li>외 {noPrice.length - 4}명</li>}
                </ul>
              )}
              {placed.length > 0 && <PriceSource views={priced} className="mt-1.5 text-[13px] text-white/55" />}
            </div>
            <div className="side-card max-sm:hidden">
              <div className="flex justify-between"><h3>팀컬러</h3><Basis k="none" /></div><p className="mt-1 font-bold">계산 준비 중</p>
            </div>
            <div className="side-card">
              <h3>빌드업 제안</h3>
              <ul className="mt-2 space-y-2 text-[15px]">
                {empty.length > 0 && <li><button type="button" className="w-full text-left p-2.5 bg-white/5 hover:bg-white/10" onClick={() => setModal({ kind: "pick", where: "xi", i: empty[0].i })}>
                  <span className="tag pick">빈 자리</span> <b>{empty.map((x) => x.s.pos).join(", ")}</b>가 비어 있어요<br /><span className="text-white/65">남은 급여 {left} 안에서 고를 수 있는 카드를 보여 드려요.</span></button></li>}
                {noTrain.length > 0 && (() => { const x = noTrain[0], m = players[x.i]!, c = cards[m.spid]; return (
                  <li><button type="button" className="w-full text-left p-2.5 bg-white/5 hover:bg-white/10" onClick={() => openPlayer(x.i, "train")}>
                    <span className="tag own">집중훈련</span> 아직 안 한 선수 <b>{noTrain.length}명</b><br />
                    <span className="text-white/65">{c?.name}부터 해 볼까요? OVR 집중이면 {ovrOf(c, { ...m, train: {} }, x.s.pos, true)} → {ovrOf(c, { ...m, train: planFor(x.s.pos, m.lv, "ovr") }, x.s.pos, true)}</span></button></li>); })()}
                {players.every((m) => !m) && <li className="text-white/65">자리를 눌러 선수를 놓아 보세요.</li>}
              </ul>
            </div>
          </aside>
        </div>
      </div>

      {modal?.kind === "player" && players[modal.i] && cards[players[modal.i]!.spid]?.ability && (
        <PlayerModal m={players[modal.i]!} card={cards[players[modal.i]!.spid]} pos={posOf(modal.i)} tab={modal.tab} flash={flash} lvOpen={lvOpen}
          setTab={(tab) => setModal({ ...modal, tab })} toggleLv={() => setLvOpen((v) => !v)} setLv={(n) => setLv(modal.i, n)}
          patch={(p) => { setFlash(""); setMember(modal.i, (m) => ({ ...m, ...(typeof p === "function" ? p(m) : p) })); }} close={closeModal} />
      )}
      {modal?.kind === "pick" && (
        <PickModal pos={modal.where === "xi" ? posOf(modal.i) : null} label={modal.where === "xi" ? posOf(modal.i) : "후보"} payLeft={modal.where === "xi" ? left + (players[modal.i] ? cards[players[modal.i]!.spid]?.ability?.pay ?? 0 : 0) : 999}
          taken={taken} filled={!!(modal.where === "xi" ? players[modal.i] : bench[modal.i])} close={closeModal}
          remove={() => { (modal.where === "xi" ? setPlayers : setBench)((ps) => ps.map((m, j) => (j === modal.i ? null : m))); closeModal(); }}
          pick={(c, lv) => {
            setCards((cs) => ({ ...cs, [c.spid]: c }));
            const m: Member = { ...blankSetup(), spid: c.spid, lv };
            (modal.where === "xi" ? setPlayers : setBench)((ps) => ps.map((x, j) => (j === modal.i ? m : x)));
            closeModal();
          }} />
      )}
    </div>
  );
}

interface PopProps {
  m: Member; card: SquadCard; price: PriceView; pos: OvrPosition; x: number; y: number; ovr: number | null; lvOpen: boolean; flash: string;
  toggleLv: () => void; setLv: (n: number) => void; open: (t: Tab) => void; swap: () => void; remove: () => void; close: () => void;
}
const PopCell = ({ v, title, lock }: { v: string | null; title: string; lock: boolean }) => v
  ? <span className="picon on" title={`${title}: ${v}`}><TraitIcon name={v} px={30} /></span>
  : <span className="picon empty" title={`${title}: ${lock ? "11강부터" : "비어 있음"}`}>{lock ? "11" : ""}</span>;
const PopRow = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex items-center gap-2"><span className="w-[60px] shrink-0 text-[12px] font-bold text-white/60 leading-tight">{label}</span><div className="flex flex-wrap gap-1">{children}</div></div>
  );
/** 카드를 누르면 뜨는 메뉴. 게임 선수 정보처럼 고유 특성 / 훈련 코치 / 획득 특성 세 줄. 폰에서는 아래에서 올라오는 판(squad.css). */
function Pop(p: PopProps) {
  const { m, card } = p, open = unlock11(m.lv);
  const below = p.y <= 55;
  return (
    <div className="pop" role="menu" aria-label={`${card.name} 메뉴`}
      style={{ left: `max(4px, min(calc(100% - 296px), calc(${p.x}% - 146px)))`, top: below ? `calc(${p.y}% + 82px)` : `calc(${p.y}% - 390px)` }}>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1"><p className="font-bold truncate">{card.name}</p><p className="text-[13px] text-white/60 num">{p.pos} OVR {p.ovr ?? "-"}, 세팅 {setCount(m)}/{setMax(m.lv)}, 집훈 {usedSlots(m.train)}/{trainingSlots(m.lv)}</p>
          <p className="text-[13px] text-white/80">{m.lv}강 시세 {p.price.price === null ? <>없음 <span className="text-white/55">({p.price.reason})</span></> : <b className="num">{bigNum(p.price.price)} BP</b>}</p></div>
        <LvBadge lv={m.lv} open={p.lvOpen} onToggle={p.toggleLv} />
      </div>
      {p.flash && <p className="mt-2 text-[13px] text-[#FFC940]">{p.flash}</p>}
      {p.lvOpen && <LvGrid lv={m.lv} onPick={p.setLv} />}
      <div className="mt-3 space-y-1.5">
        <PopRow label="고유 특성">{(card.ability?.traits ?? []).map((t) => <span key={t} className="picon" title={`고유 특성: ${t}`}><TraitIcon name={t} px={30} /></span>)}</PopRow>
        <PopRow label="훈련 코치">{m.coach.map((v, i) => <PopCell key={i} v={v} title={`훈련코치 ${i + 1}`} lock={false} />)}</PopRow>
        <PopRow label="획득 특성"><PopCell v={m.c11} title="11강 훈련코치" lock={!open} /><PopCell v={m.gold} title="신규특성" lock={!open} /><PopCell v={m.trait} title="특성" lock={!open} /></PopRow>
      </div>
      <div className="grid9 mt-3">
        {([["stat", "능력치"], ["face", "미페"], ["trait", "특성"], ["gold", "신규\n특성"], ["coach", "훈련\n코치"], ["train", "집중\n훈련"]] as [Tab, string][]).map(([t, l]) => (
          <button type="button" key={t} role="menuitem" className="whitespace-pre-line" disabled={!card.ability} onClick={() => p.open(t)}>{l}</button>
        ))}
        <button type="button" role="menuitem" onClick={p.swap}>바꾸기</button>
        <button type="button" role="menuitem" className="warn" onClick={p.remove}>빼기</button>
      </div>
      {!card.ability && <p className="mt-2 text-[13px] text-white/60">이 카드는 능력치를 아직 모으지 않아서 설정을 열 수 없어요.</p>}
      <button type="button" onClick={p.close} className="sm:hidden mt-3 w-full h-11 border border-white/20 font-bold">닫기</button>
    </div>
  );
}
