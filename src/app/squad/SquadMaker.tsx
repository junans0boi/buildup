"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LOADING, priceKey, priceLabel, PriceSource, usePrices, type PriceMap } from "@/components/Price";
import { PlayerCard } from "@/components/PlayerCard";
import { bigNum } from "@/lib/format";
import type { OvrPosition } from "@/lib/ovr";
import type { PriceView } from "@/lib/price/actions";
import type { SquadCard } from "@/lib/squad/queries";
import { blankSetup, coachPatch, enforce, planFor, sameTrain, setCount, setMax, TRAIN_MODES, TRAIT_DESC, unlock11, usedSlots, type Setup, type TrainMode } from "@/lib/squad/setup";
import { communityHref, FORMATIONS, PAY_CAP, parseSquad, playersParam, SQUAD_COOKIE, squadCookie, squadHref, type Placed, type Squad } from "@/lib/squad/squad";
import { trainingSlots } from "@/lib/squad/training";
import { choose, colorIdsOf, effectsFor, judge } from "@/lib/teamcolor/active";
import { adaptBonus, colorDelta, MAX_ADAPT, OWN_ADAPT, type ColorRow } from "@/lib/teamcolor/real";
import { cardsOf, teamColorRows } from "./actions";
import { LoadLast } from "./LoadLast";
import { PickModal } from "./PickModal";
import { PlayerModal, type Patch, type Tab } from "./PlayerModal";
import { Basis, helperOf, HelperNote, isPref, lcls, LvBadge, LvGrid, NO_MGR, ovrOf, PrefSeg, rankerOf, short, TraitIcon, useCached, useStored, type Member, type Pref } from "./ui";

const SETUPS_KEY = "buildup.squad.setups";
const BENCH_KEY = "buildup.squad.bench";
/** 주소에 스쿼드가 없을 때(다른 메뉴에서 돌아올 때) 되살릴 마지막 스쿼드. 주소와 같은 꼴(f, p)로 둔다. */
const SQUAD_KEY = "buildup.squad.last";
const SHOW0 = { lv: true, pay: true, set: true, tr: true };
const isShow = (v: unknown): v is typeof SHOW0 => !!v && typeof v === "object" && Object.keys(SHOW0).every((k) => typeof (v as Record<string, unknown>)[k] === "boolean");
const isSel = (v: unknown): v is number | null => v === null || (Number.isInteger(v) && (v as number) >= 0);
const BENCH = 7;
/** 고른 소속·특성 팀컬러(0 끔, 없으면 기본). */
type TcPick = { affiliation?: number; feature?: number };
const isAdapt = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_ADAPT;
const isTcPick = (v: unknown): v is TcPick => !!v && typeof v === "object" && Object.values(v).every((x) => Number.isInteger(x));
/** 팀컬러 표는 선발이 바뀔 때만 다시 받는다. key = 정렬한 id 목록. */
const colorCache = new Map<string, Promise<ColorRow[]>>();
const rowsOf = (key: string) => {
  if (!colorCache.has(key)) colorCache.set(key, teamColorRows(key ? key.split(",").map(Number) : []).catch(() => []));
  return colorCache.get(key)!;
};

interface Props { formation: string; players: (Placed | null)[]; cards: Record<number, SquadCard>; prices: PriceMap }

const Loading = () => <div className="sqm min-h-[70vh]"><p className="max-w-page mx-auto px-5 py-10 text-mute">불러오는 중이에요.</p></div>;

/** 세팅·후보는 이 브라우저(localStorage)에만 있어서, 서버 화면과 어긋나지 않게 브라우저에서만 그린다. */
export function SquadMaker(props: Props) {
  const client = useSyncExternalStore(() => () => {}, () => true, () => false);
  return client ? <Maker {...props} /> : <Loading />;
}

const read = <T,>(k: string, fallback: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? "null") as T) ?? fallback; } catch { return fallback; } };
const toMember = (p: Placed, saved: Record<number, Setup>): Member => ({ ...blankSetup(), ...saved[p.spid], spid: p.spid, lv: p.lv });
const season = (c?: SquadCard) => (c ? { name: c.className, img: c.classImg } : undefined);

type Where = "xi" | "bench";
type Modal = { kind: "player"; i: number; tab: Tab } | { kind: "pick"; where: Where; i: number } | null;
/** 경기장 위 표시 위치. FORMATIONS의 y(5~89)를 전광판 아래(24%)부터 골키퍼가 잘리지 않는 84%까지로 줄인다. */
const disp = (y: number) => 20 + y * 0.72;
/** 원근: 먼 쪽(위) 카드는 작게. */
const depth = (y: number) => 0.84 + disp(y) * 0.002;

function Maker(props: Props) {
  // 주소에 선수가 없으면 이 브라우저에 남은 마지막 스쿼드로
  const [start] = useState<Squad>(() => {
    if (new URLSearchParams(location.search).has("p")) return props;
    const last = read<{ f?: unknown; p?: unknown } | null>(SQUAD_KEY, null);
    return last && typeof last.f === "string" && typeof last.p === "string" ? parseSquad({ f: last.f, p: last.p }) : props;
  });
  const [formation, setFormation] = useState(start.formation);
  const [players, setPlayers] = useState<(Member | null)[]>(() => { const s = read<Record<number, Setup>>(SETUPS_KEY, {}); return start.players.map((p) => (p ? toMember(p, s) : null)); });
  const [bench, setBench] = useState<(Member | null)[]>(() => { const b = read<(Placed | null)[]>(BENCH_KEY, []); return Array.from({ length: BENCH }, (_, i) => (b[i] ? toMember(b[i]!, {}) : null)); });
  const [cards, setCards] = useState<Record<number, SquadCard>>(props.cards);
  const [sel, setSel] = useStored<number | null>("buildup.squad.sel", null, isSel);
  const [lvOpen, setLvOpen] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [flash, setFlash] = useState("");
  const [show, setShow] = useStored("buildup.squad.show", SHOW0, isShow);
  const [pref, setPref] = useStored<Pref>("buildup.squad.pref", "pub", isPref);
  const [tcPick, setTcPick] = useStored<TcPick>("buildup.squad.tc", {}, isTcPick);
  const [adapt, setAdapt] = useStored("buildup.squad.adapt", OWN_ADAPT, isAdapt);
  const [copied, setCopied] = useState(false);
  const [pop, setPop] = useState(false);
  /** 자리 바꾸기: 고른 선수. 다음에 누른 자리(선발·후보, 빈 자리 포함)와 맞바꾼다. */
  const [swapFrom, setSwapFrom] = useState<{ where: Where; i: number } | null>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const slots = FORMATIONS[formation];
  // 서버가 모르는 카드(쿠키가 없던 첫 방문의 되살린 스쿼드 등)만 따로 불러온다.
  // 시세보다 먼저 둔다: 서버 액션은 하나씩 차례로 돌아서, 뒤에 서면 시세를 다 받을 때까지 이름이 비어 있다
  useEffect(() => {
    let on = true;
    const need = [...players, ...bench].filter((m): m is Member => !!m && !cards[m.spid]).map((m) => m.spid);
    if (!need.length) return;
    // 못 찾은 카드만 오면 상태를 안 바꾼다: 바꾸면 cards가 새로 생겨 이 효과가 끝없이 다시 돈다
    cardsOf(need).then((got) => { if (on && got.length) setCards((c) => ({ ...c, ...Object.fromEntries(got.map((x) => [x.spid, x])) })); }).catch(() => {});
    return () => { on = false; };
  }, [players, bench, cards]);
  // 시세는 선발 11명만 받는다(구단가치 합계도 선발 기준). 오늘 캐시는 서버가 처음부터 넘겨 준다
  const prices = usePrices(players.flatMap((m) => (m ? [[m.spid, m.lv] as [number, number]] : [])), props.prices);
  const priceOf = (m: Member): PriceView => prices[priceKey(m.spid, m.lv)] ?? LOADING;

  const closeModal = () => { setModal(null); setFlash(""); setLvOpen(false); };

  // 주소에는 포메이션·선수·강화(공유용), 브라우저에는 선수별 세팅과 후보
  useEffect(() => {
    const sq: Squad = { formation, players: players.map((m) => (m ? { spid: m.spid, lv: m.lv } : null)) };
    // Next 16은 null 상태의 replaceState를 라우터 이동으로 받아 대기 중인 서버 액션(카드·시세·팀컬러)을 버린다(영영 안 끝남). Next 상태(__NA)를 그대로 넘겨 주소만 바꾼다
    history.replaceState({ ...history.state }, "", squadHref(sq));
    localStorage.setItem(SQUAD_KEY, JSON.stringify({ f: formation, p: playersParam(sq) }));
    const saved = read<Record<number, Setup>>(SETUPS_KEY, {});
    for (const m of players) if (m) { const { spid, lv: _lv, ...s } = m; void _lv; saved[spid] = s; }
    localStorage.setItem(SETUPS_KEY, JSON.stringify(saved));
  }, [formation, players]);
  useEffect(() => { localStorage.setItem(BENCH_KEY, JSON.stringify(bench.map((m) => (m ? { spid: m.spid, lv: m.lv } : null)))); }, [bench]);
  useEffect(() => {
    const sq: Squad = { formation, players: players.map((m) => (m ? { spid: m.spid, lv: m.lv } : null)) };
    document.cookie = `${SQUAD_COOKIE}=${squadCookie(sq, bench)}; path=/squad; max-age=31536000; samesite=lax`;
  }, [formation, players, bench]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key !== "Escape") return; if (swapFrom) setSwapFrom(null); else if (modal) closeModal(); else if (pop) { setPop(false); setLvOpen(false); } else { setSel(null); setLvOpen(false); } };
    // 카드 메뉴 바깥을 누르면 메뉴만 닫는다(오른쪽 추천 패널은 그대로)
    const onDown = (e: PointerEvent) => { const t = e.target as Element; if (pop && !modal && !popRef.current?.contains(t) && !t.closest(".sq-slot")) { setPop(false); setLvOpen(false); } };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  });

  const posOf = (i: number) => slots[i].pos;
  // 팀컬러(17단계): 선발 카드의 소속·관계 팀컬러로 켜지는 단계를 센다
  const colorKey = colorIdsOf(players.map((m) => (m ? cards[m.spid] : undefined))).sort((a, b) => a - b).join(",");
  const colorRows = useCached(colorKey, rowsOf);
  const judged = judge(players.flatMap((m) => (m ? [{ spid: m.spid, grade: m.lv, teamColors: cards[m.spid]?.teamColors ?? null }] : [])), new Map((colorRows ?? []).map((r) => [r.id, r])));
  const choice = choose(judged, tcPick);
  // 선발 i의 적응도 + 팀컬러 보너스(세부 보너스는 그 자리 가중치에 따라 다르다)
  const extraOf = (i: number) => {
    const m = players[i], c = m ? cards[m.spid] : undefined;
    return adaptBonus(adapt) + (m && c?.ability ? colorDelta(c.ability.stats, posOf(i), m.lv, effectsFor(c, m.lv, choice), adapt) : 0);
  };
  const ovr = (i: number) => { const m = players[i]; return m ? ovrOf(cards[m.spid], m, posOf(i), show.tr, extraOf(i)) : null; };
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
  const waiting = priced.filter((v) => v.price === null && v.wait).length;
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
  const select = (i: number | null) => { setSel(i); setPop(i !== null); setLvOpen(false); setFlash(""); };
  const openPlayer = (i: number, tab: Tab) => { setSel(i); setPop(false); setLvOpen(false); setFlash(""); setModal({ kind: "player", i, tab }); };
  const startSwap = (i: number) => { setSwapFrom({ where: "xi", i }); setPop(false); setLvOpen(false); };
  /** swapFrom 선수와 (where, i) 자리를 맞바꾼다. 세팅은 선수를 따라간다. */
  const swapTo = (where: Where, i: number) => {
    const a = swapFrom!;
    setSwapFrom(null);
    if (a.where === where && a.i === i) return;
    const get = (w: Where, j: number) => (w === "xi" ? players : bench)[j];
    const ma = get(a.where, a.i), mb = get(where, i);
    const put = (w: Where, j: number, m: Member | null) => (w === "xi" ? setPlayers : setBench)((ps) => ps.map((x, k) => (k === j ? m : x)));
    put(a.where, a.i, mb);
    put(where, i, ma);
    setSel(where === "xi" && ma ? i : null);
  };
  const removeAt = (i: number) => { setPlayers((ps) => ps.map((m, j) => (j === i ? null : m))); setSel(null); setPop(false); };
  const bulk = (mode: TrainMode | "clear") => setPlayers((ps) => ps.map((m, i) => (m ? { ...m, train: mode === "clear" ? {} : planFor(posOf(i), m.lv, mode) } : m)));
  const changeFormation = (f: string) => { setFormation(f); setSel(null); setPlayers((ps) => FORMATIONS[f].map((_, i) => ps[i] ?? null)); };
  const reset = () => { if (confirm("스쿼드, 세팅, 후보를 모두 비울까요?")) { setPlayers(slots.map(() => null)); setBench(Array(BENCH).fill(null)); setSel(null); } };
  const community = communityHref({ formation, players: players.map((m) => (m ? { spid: m.spid, lv: m.lv } : null)) });
  const taken = new Set([...players, ...bench].filter((m): m is Member => !!m).map((m) => m.spid));

  const selM = sel !== null ? players[sel] : null;
  const selCard = selM ? cards[selM.spid] : undefined;

  return (
    <div className="sqm">
      <div className="sq-page max-w-page mx-auto px-5 pt-6 pb-12 max-sm:px-4">
        <div className="sq-head flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="font-num text-[34px] font-extrabold leading-tight">스쿼드메이커</h1>
            <p className="text-mute">
              {placed.length === 0 ? "자리를 눌러 선수를 놓아 보세요."
                : <>{placed.length}명을 놓았어요. 급여는 <b className={`num ${left < 0 ? "text-warn" : "text-amber"}`}>{left}</b> {left < 0 ? "넘었고" : "남았고"}, {empty.length ? <>{empty.map((x) => x.s.pos).join(", ")}가 비어 있어요.</> : "11자리를 다 채웠어요."}</>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 max-sm:flex-nowrap max-sm:w-full max-sm:overflow-x-auto max-sm:pb-1" role="group" aria-label="포메이션">
            {Object.keys(FORMATIONS).map((f) => <button type="button" key={f} className="chip num" aria-pressed={f === formation} onClick={() => changeFormation(f)}>{f}</button>)}
          </div>
        </div>

        <LoadLast dirty={[...players, ...bench].some(Boolean)} apply={(r) => {
          const saved = read<Record<number, Setup>>(SETUPS_KEY, {});
          setCards((c) => ({ ...c, ...r.cards }));
          setFormation(r.formation);
          setPlayers(r.players.map((p) => (p ? toMember(p, saved) : null)));
          setBench(Array.from({ length: BENCH }, (_, i) => (r.bench[i] ? toMember(r.bench[i], {}) : null)));
          setSel(null);
          // 팀컬러는 자동 판정(가장 높은 단계), 적응도는 오래 쓴 선수 기준 5
          setTcPick({});
          setAdapt(OWN_ADAPT);
        }} />

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="font-bold text-mute max-sm:w-full" id="show-label">카드에 보기</span>
          <span className="flex flex-wrap gap-2 max-sm:flex-nowrap max-sm:w-full max-sm:overflow-x-auto max-sm:pb-1" role="group" aria-labelledby="show-label">
            {([["lv", "강화"], ["pay", "급여"], ["set", "세팅"], ["tr", "집중훈련 반영 OVR"]] as const).map(([k, l]) => (
              <button type="button" key={k} className="chip" aria-pressed={show[k]} onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}>{l}</button>
            ))}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="field !min-h-[44px] max-sm:w-full">
            <span className="font-bold text-mute whitespace-nowrap">집중훈련 한 번에</span>
            <select value="" onChange={(e) => e.target.value && bulk(e.target.value as TrainMode | "clear")} className="min-h-[44px] min-w-0 flex-1 bg-transparent font-bold outline-none">
              <option value="">선수 전체에 적용…</option><option value="ovr">OVR 집중</option><option value="mgr">감독모드 집중</option><option value="pub">공식경기 집중</option><option value="clear">모두 비우기</option>
            </select>
          </label>
          <span className="flex gap-2 lg:ml-auto max-sm:w-full max-sm:overflow-x-auto">
            <button type="button" className="btn ghost" onClick={() => navigator.clipboard?.writeText(location.href).then(() => setCopied(true))}>{copied ? "복사했어요" : "주소 복사"}</button>
            {community && <Link href={community} className="btn ghost">커뮤니티 공유</Link>}
            <button type="button" className="btn ghost text-mute" onClick={reset}>초기화</button>
          </span>
        </div>

        <div className="sq-grid mt-5">
          <section aria-label="내 스쿼드" className="min-w-0">
            {swapFrom && (
              <p className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-amber px-3 py-2" role="status">
                <b>{cards[(swapFrom.where === "xi" ? players : bench)[swapFrom.i]?.spid ?? 0]?.name ?? "선수"}</b>와 맞바꿀 자리를 눌러 주세요(후보·빈 자리도 돼요).
                <button type="button" className="btn ghost min-h-11 ml-auto" onClick={() => setSwapFrom(null)}>취소</button>
              </p>
            )}
            <div className="sq-pitchbox">
            <div className={`sq-pitch ${show.lv ? "" : "sq-nolv"}`}>
              <div className="sq-turf" aria-hidden="true">
                <svg viewBox="0 0 680 1050" preserveAspectRatio="none" fill="none" stroke="rgba(242,245,247,.62)" strokeWidth="4">
                  <rect x="2" y="2" width="676" height="1046" /><path d="M2 525h676" />
                  <circle cx="340" cy="525" r="91.5" /><circle cx="340" cy="525" r="5" fill="rgba(242,245,247,.62)" />
                  <rect x="138.5" y="2" width="403" height="165" /><rect x="248.5" y="2" width="183" height="55" /><path d="M267 167a91.5 91.5 0 0 0 146 0" />
                  <rect x="138.5" y="883" width="403" height="165" /><rect x="248.5" y="993" width="183" height="55" /><path d="M267 883a91.5 91.5 0 0 1 146 0" />
                  <circle cx="340" cy="112" r="5" fill="rgba(242,245,247,.62)" /><circle cx="340" cy="938" r="5" fill="rgba(242,245,247,.62)" />
                </svg>
              </div>
              <div className="sq-lamps l" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>
              <div className="sq-lamps r" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>
              <div className="sq-board" role="group" aria-label="스쿼드 요약">
                <div title={`선발 ${placed.length}명의 강화 단계 시세 합계${noPrice.length ? `, 시세 없는 ${noPrice.length}명 제외` : ""}`}><small>스쿼드 가치</small><b>{placed.length - noPrice.length > 0 ? bigNum(value) : "–"}</b>
                  {noPrice.length > 0 && <small>{waiting ? `받는 중 ${waiting}명` : `${noPrice.length}명 빠짐`}</small>}</div>
                <div><small>평균 OVR</small><b>{avg}</b></div>
                <div><small>급여</small><b className={left < 0 ? "x" : "w"}>{payUsed}<span>/{PAY_CAP}</span></b></div>
                <div><small>놓은 선수</small><b className="w">{placed.length}<span>/{slots.length}</span></b></div>
              </div>
              <div className="sq-slots">
                {slots.map((s, i) => {
                  const m = players[i], c = m ? cards[m.spid] : undefined;
                  const style = { left: `${s.x}%`, top: `${disp(s.y)}%`, zIndex: 100 - Math.round(disp(s.y)), "--s": depth(s.y) } as React.CSSProperties;
                  if (!m) return (
                    <button type="button" key={i} style={style} className="sq-empty" aria-label={`${s.pos} 빈 자리, 선수 고르기`} onClick={() => { if (swapFrom) return swapTo("xi", i); select(null); setModal({ kind: "pick", where: "xi", i }); }}>
                      <b>{s.pos}</b><span>+ 선수</span>
                    </button>
                  );
                  const o = ovr(i), n = usedSlots(m.train), v = priceOf(m);
                  return (
                    <button type="button" key={i} style={style} className={`sq-slot ${swapFrom?.where === "xi" && swapFrom.i === i ? "sq-swapping" : ""}`} aria-pressed={sel === i}
                      aria-label={`${s.pos} ${c?.name ?? ""} ${m.lv}강 OVR ${o ?? "-"}, 세팅 ${setCount(m)}개, 집중훈련 ${n}칸, 추천 보기`}
                      onClick={() => (swapFrom ? swapTo("xi", i) : select(sel === i && pop ? null : i))}>
                      <PlayerCard decorative spid={m.face ?? m.spid} name={c?.name ?? ""} pos={s.pos} ovr={o ?? 0} lv={m.lv} pay={show.pay ? c?.ability?.pay ?? null : null} season={season(c)} />
                      <span className="sq-name">{short(c?.name ?? "")}</span>
                      <span className={`sq-price ${v.price === null ? "no" : ""}`} title={v.price === null ? `${m.lv}강 시세 없음: ${v.reason}` : `${m.lv}강 시세 ${bigNum(v.price)} BP`}>{v.price === null && v.wait ? "시세 확인 중" : priceLabel(v)}</span>
                      {(show.set && setCount(m) > 0) || n > 0 ? (
                        <span className="sq-chips">
                          {show.set && setCount(m) > 0 && <span title={`세팅 ${setCount(m)}/${setMax(m.lv)}`}>세팅 {setCount(m)}/{setMax(m.lv)}</span>}
                          {n > 0 && <span className="tr" title={`집중훈련 ${n}칸`}>집{n}</span>}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
            {pop && sel !== null && selM && selCard && (() => {
              const s = slots[sel], y = disp(s.y), below = y <= 55;
              // 경기장은 5:6이라 폭 11% = 높이 9.2%. 카드 반 높이만큼 비켜서 띄운다
              const at = { left: `clamp(4px, calc(${s.x}% - 146px), calc(100% - 296px))`, ...(below ? { top: `${y + 9.2}%` } : { bottom: `${100 - y + 9.2}%` }) };
              const sc = selCard.ability;
              return (
                <div ref={popRef} className="sq-pop" style={at} role="dialog" aria-label={`${selCard.name} 메뉴`}>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1"><p className="font-bold truncate">{selCard.name}</p>
                      <p className="text-[13px] text-mute num">{s.pos} OVR {ovr(sel) ?? "-"}, 세팅 {setCount(selM)}/{setMax(selM.lv)}, 집훈 {usedSlots(selM.train)}/{trainingSlots(selM.lv)}</p></div>
                    <LvBadge lv={selM.lv} open={lvOpen} onToggle={() => setLvOpen((v) => !v)} />
                  </div>
                  {lvOpen && <LvGrid lv={selM.lv} onPick={(n) => setLv(sel, n)} />}
                  <div className="mt-2 flex flex-wrap gap-1" aria-label="적용한 세팅">
                    {selM.coach.map((v, i) => <Cell key={i} v={v} title={`훈련코치 ${i + 1}`} lock={false} />)}
                    <Cell v={selM.c11} title="11강 특성" lock={!unlock11(selM.lv)} /><Cell v={selM.gold} title="신규특성" lock={false} /><Cell v={selM.trait} title="특성" lock={false} />
                  </div>
                  {flash && <p className="mt-2 text-[13px] text-amber">{flash}</p>}
                  <div className="sq-pop-grid mt-3">
                    {([["stat", "능력치"], ["face", "미페"], ["trait", "특성"], ["gold", "신규특성"], ["coach", "훈련코치"], ["train", "집중훈련"]] as [Tab, string][]).map(([t, l]) => (
                      <button type="button" key={t} disabled={!sc} onClick={() => openPlayer(sel, t)}>{l}</button>
                    ))}
                    <button type="button" onClick={() => { setPop(false); setModal({ kind: "pick", where: "xi", i: sel }); }}>바꾸기</button>
                    <button type="button" onClick={() => startSwap(sel)}>자리 이동</button>
                    <button type="button" className="warn" onClick={() => removeAt(sel)}>빼기</button>
                  </div>
                  {!sc && <p className="mt-2 text-[13px] text-mute">능력치를 아직 모으지 않은 카드라 세팅을 열 수 없어요.</p>}
                  <button type="button" className="sm:hidden mt-3 w-full min-h-11 rounded-lg border border-rule font-bold" onClick={() => { setPop(false); setLvOpen(false); }}>닫기</button>
                </div>
              );
            })()}
            </div>

            <section className="mt-4" aria-label="후보">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 className="font-bold">후보 <span className="num text-mute">{bench.filter(Boolean).length}/{BENCH}</span></h2>
                <p className="text-[14px] text-mute">후보는 급여 합계에 넣지 않아요.</p>
              </div>
              <div className="sq-bench">
                {bench.map((m, i) => {
                  const c = m ? cards[m.spid] : undefined, a = c?.ability;
                  if (!m) return <button type="button" key={i} aria-label={`후보 ${i + 1} 빈 자리, ${swapFrom ? "여기로 옮기기" : "선수 고르기"}`} onClick={() => (swapFrom ? swapTo("bench", i) : setModal({ kind: "pick", where: "bench", i }))}>후보 {i + 1}</button>;
                  const o = a?.position ? ovrOf(c, m, a.position as OvrPosition, false, adaptBonus(adapt)) : null;
                  return (
                    <button type="button" key={i} className="f" aria-label={`후보 ${c?.name ?? ""} ${m.lv}강, ${swapFrom ? "자리 맞바꾸기" : "바꾸기"}`} onClick={() => (swapFrom ? swapTo("bench", i) : setModal({ kind: "pick", where: "bench", i }))}>
                      <PlayerCard decorative size="xs" spid={m.spid} name={c?.name ?? ""} pos={a?.position ?? "-"} ovr={o ?? 0} lv={m.lv} season={season(c)} />
                      <em>{short(c?.name ?? "")}</em>
                    </button>
                  );
                })}
              </div>
            </section>
          </section>

          <aside className="grid gap-4 min-w-0 content-start" aria-label="급여와 추천">
            <div className="box p-[18px]">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-bold text-[17px]">급여 <Basis k="off" /></h2>
                <span className="num text-[26px]">{payUsed} <span className="text-mute text-[18px]">/ {PAY_CAP}</span></span>
              </div>
              <div className={`sq-paybar ${left < empty.length * 20 ? "warn" : ""}`} role="img" aria-label={`급여 ${PAY_CAP} 중 ${payUsed} 사용`}><i style={{ width: `${Math.min(100, (payUsed / PAY_CAP) * 100)}%` }} /></div>
              <p className="text-mute">
                남은 <b className="num text-chalk text-[17px]">{left}</b>
                {empty.length > 0 && <>, 빈 {empty.length}자리에 평균 <b className="num text-chalk text-[17px]">{Math.floor(left / empty.length)}</b>씩 쓸 수 있어요.</>}
              </p>
              <div className="sq-kv">
                <div>
                  <small>스쿼드 가치 <span className="text-[12px]">선발 {placed.length}명</span></small>
                  <b>{placed.length - noPrice.length > 0 ? bigNum(value) : "-"} <span className="text-mute text-[15px]">BP</span></b>
                </div>
              </div>
              <div className="mt-3 grid gap-1.5 text-[15px]" aria-label="팀컬러">
                <label className="grid gap-1"><small className="text-mute">선수 적응도(모든 선수 같은 값)</small>
                  <select className="min-h-11 rounded-md bg-stand2 border border-rule px-2" value={adapt} onChange={(e) => setAdapt(Number(e.target.value))}>
                    {Array.from({ length: MAX_ADAPT }, (_, i) => <option key={i} value={i + 1}>{i + 1}단계 (+{i}){i + 1 === OWN_ADAPT ? " · 오래 쓴 선수" : i === 0 ? " · 새로 산 카드" : ""}</option>)}
                  </select>
                </label>
                <p className="font-bold">팀컬러 {colorRows === null && colorKey && <span className="text-mute font-normal">불러오는 중…</span>}</p>
                <label className="grid gap-1"><small className="text-mute">소속</small>
                  <select className="min-h-11 rounded-md bg-stand2 border border-rule px-2" value={choice.affiliation?.id ?? 0} onChange={(e) => setTcPick((p) => ({ ...p, affiliation: Number(e.target.value) }))}>
                    {judged.affiliation.map((a) => <option key={a.id} value={a.id}>{a.name} {a.effect.level}단계 ({a.count}명{a.next ? `, ${a.next}명이면 다음 단계` : ""})</option>)}
                    <option value={0}>{judged.affiliation.length ? "끄기" : "3명 이상 겹치는 소속 없음"}</option>
                  </select>
                </label>
                {judged.feature.length > 0 && (
                  <label className="grid gap-1"><small className="text-mute">특성</small>
                    <select className="min-h-11 rounded-md bg-stand2 border border-rule px-2" value={choice.feature?.id ?? 0} onChange={(e) => setTcPick((p) => ({ ...p, feature: Number(e.target.value) }))}>
                      <option value={0}>끄기</option>
                      {judged.feature.map((a) => <option key={a.id} value={a.id}>{a.name} {a.effect.level}단계 ({a.count}명)</option>)}
                    </select>
                  </label>
                )}
                <p className="text-mute">강화: {choice.enhance ? `${choice.enhance.name} ${choice.enhance.effect.level}단계 (${choice.enhance.minGrade}강 이상 ${choice.enhance.count}명)` : "없음"}</p>
                {[choice.affiliation, choice.feature, choice.enhance].some(Boolean) && <p className="text-mute">켜진 팀컬러의 전체·세부 보너스를 그 팀컬러 선수 OVR에 넣었어요. 단일팀·단일국가는 세지 않아요.</p>}
                {judged.unknown > 0 && <p className="text-mute">팀컬러를 아직 모르는 선수 {judged.unknown}명은 세지 않았어요.</p>}
              </div>
              {noPrice.length > 0 && (
                <ul className="mt-2 text-[14px] text-mute space-y-0.5">
                  <li className="font-bold text-chalk">{noPrice.length}명은 시세 없음{placed.length - noPrice.length > 0 ? "이라 합계에서 빠졌어요" : ""}</li>
                  {noPrice.slice(0, 4).map((m) => { const v = priceOf(m); return <li key={m.spid}>{short(cards[m.spid]?.name ?? "")} {m.lv}강: {v.price === null ? v.reason : ""}</li>; })}
                  {noPrice.length > 4 && <li>외 {noPrice.length - 4}명</li>}
                </ul>
              )}
              {placed.length > 0 && <PriceSource views={priced} className="mt-1.5 text-[13px] text-mute" />}
              <div className="mt-4 pt-3 border-t border-rule">
                <p className="font-bold flex flex-wrap items-center gap-2">평균 OVR <span className="num text-[22px] text-amber">{avg}</span> {show.tr && trained ? <span className="basis un">집중훈련 {trained}명 반영</span> : <Basis k="off" />}</p>
                <p className="mt-1 text-[14px] text-mute">라인별 평균</p>
                <dl className="mt-2 space-y-1.5">
                  {(["fw", "mf", "df", "gk"] as const).map((k) => { const v = lineAvg(k); return (
                    <div key={k} className="grid grid-cols-[34px_1fr_36px] items-center gap-2">
                      <dt><span className={`pos ${k} !min-w-0 !text-[12px]`}>{k.toUpperCase()}</span></dt>
                      <dd className="sq-line"><i className={k} style={{ width: `${v ? Math.max(0, (v - 100) * 2.5) : 0}%` }} /></dd>
                      <dd className="num text-right">{v ?? "-"}</dd>
                    </div>); })}
                </dl>
              </div>
            </div>

            <div className="box sq-reco" aria-live="polite">
              {sel !== null && selM && selCard ? (
                <Reco pref={pref} setPref={setPref} m={selM} card={selCard} price={priceOf(selM)} pos={posOf(sel)} ovr={ovr(sel)} extra={extraOf(sel)} lvOpen={lvOpen} flash={flash}
                  toggleLv={() => setLvOpen((v) => !v)} setLv={(n) => setLv(sel, n)} open={(t) => openPlayer(sel, t)}
                  train={(train) => setMember(sel, (x) => ({ ...x, train }))} patch={(q) => { setFlash(""); setMember(sel, (x) => ({ ...x, ...(typeof q === "function" ? q(x) : q) })); }}
                  swap={() => setModal({ kind: "pick", where: "xi", i: sel })} move={() => startSwap(sel)} remove={() => removeAt(sel)} close={() => setSel(null)} />
              ) : (
                <>
                  <h2 className="font-bold text-[19px]">선수 추천</h2>
                  <p className="mt-1 text-mute">경기장의 카드를 누르면 여기에 그 선수의 획득 특성·훈련코치·집중훈련 추천이 떠요.</p>
                </>
              )}
            </div>
            <div className="box sq-reco">
              <h2 className="font-bold text-[19px]">빌드업 제안</h2>
                  <ul className="mt-3 grid gap-2">
                    {empty.length > 0 && <li><button type="button" className="sq-tip" onClick={() => setModal({ kind: "pick", where: "xi", i: empty[0].i })}>
                      <span className="tag pick">빈 자리</span> <b>{empty.map((x) => x.s.pos).join(", ")}</b>가 비어 있어요<br /><span className="text-mute">남은 급여 {left} 안에서 고를 수 있는 카드를 보여 드려요.</span></button></li>}
                    {noTrain.length > 0 && (() => { const x = noTrain[0], m = players[x.i]!, c = cards[m.spid]; return (
                      <li><button type="button" className="sq-tip" onClick={() => openPlayer(x.i, "train")}>
                        <span className="tag own">집중훈련</span> 아직 안 한 선수 <b>{noTrain.length}명</b><br />
                        <span className="text-mute">{c?.name}부터 해 볼까요? OVR 집중이면 <span className="num">{ovrOf(c, { ...m, train: {} }, x.s.pos, true, extraOf(x.i))} → {ovrOf(c, { ...m, train: planFor(x.s.pos, m.lv, "ovr") }, x.s.pos, true, extraOf(x.i))}</span></span></button></li>); })()}
                    {players.every((m) => !m) && <li className="text-mute">자리를 눌러 선수를 놓아 보세요.</li>}
                    {empty.length === 0 && noTrain.length === 0 && <li className="text-mute">빈 자리도, 집중훈련 안 한 선수도 없어요.</li>}
              </ul>
            </div>
          </aside>
        </div>
      </div>

      {modal?.kind === "player" && players[modal.i] && cards[players[modal.i]!.spid]?.ability && (
        <PlayerModal pref={pref} setPref={setPref} m={players[modal.i]!} card={cards[players[modal.i]!.spid]} pos={posOf(modal.i)} extra={extraOf(modal.i)} tab={modal.tab} flash={flash} lvOpen={lvOpen}
          setTab={(tab) => setModal({ ...modal, tab })} toggleLv={() => setLvOpen((v) => !v)} setLv={(n) => setLv(modal.i, n)}
          patch={(p) => { setFlash(""); setMember(modal.i, (m) => ({ ...m, ...(typeof p === "function" ? p(m) : p) })); }} close={closeModal} />
      )}
      {modal?.kind === "pick" && (
        <PickModal pos={modal.where === "xi" ? posOf(modal.i) : null} label={modal.where === "xi" ? posOf(modal.i) : "후보"} payLeft={modal.where === "xi" ? left + (players[modal.i] ? cards[players[modal.i]!.spid]?.ability?.pay ?? 0 : 0) : 999}
          taken={taken} filled={!!(modal.where === "xi" ? players[modal.i] : bench[modal.i])} current={(modal.where === "xi" ? players : bench)[modal.i] ?? undefined} close={closeModal}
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

interface RecoProps {
  pref: Pref; setPref: (v: Pref) => void; m: Member; card: SquadCard; price: PriceView; pos: OvrPosition; ovr: number | null; extra: number; lvOpen: boolean; flash: string;
  toggleLv: () => void; setLv: (n: number) => void; open: (t: Tab) => void; train: (t: Setup["train"]) => void; patch: Patch; swap: () => void; move: () => void; remove: () => void; close: () => void;
}

const Cell = ({ v, title, lock }: { v: string | null; title: string; lock: boolean }) => v
  ? <span className="picon on" title={`${title}: ${v}`}><TraitIcon name={v} px={30} /></span>
  : <span className="picon empty" title={`${title}: ${lock ? "11강부터" : "비어 있음"}`}>{lock ? "11" : ""}</span>;

/** 오른쪽 추천 패널(시안 D 구조). 놓은 선수 카드 + 세팅 열기 + 획득 특성·훈련코치·집중훈련 추천. */
function Reco(p: RecoProps) {
  const { m, card, pos } = p, a = card.ability, open11 = unlock11(m.lv), own = a?.traits ?? [];
  const rk = useCached(p.pref === "mgr" ? `${pos}|mgr` : "", rankerOf);
  const h = useCached(p.pref === "pub" ? `${pos}|${m.spid}` : "", helperOf);
  // 공식경기 = 넥슨 코치헬퍼 5강 획득(특성), 감독모드 = 감독모드 랭커 카드가 가진 특성 집계
  const rows = p.pref === "pub" ? (h?.ok ? h.data.t5.map((r) => ({ name: r.name, pct: Math.round(r.ratio * 1000) / 10 })) : null)
    : rk ? rk.traits.map((r) => ({ name: r.trait, pct: rk.total ? Math.round((r.n / rk.total) * 100) : 0 })) : null;
  const combo = h?.ok ? h.data.combos[0] : undefined;
  const at = (train: Setup["train"]) => ovrOf(card, { ...m, train }, pos, true, p.extra);
  const plans = Object.fromEntries((Object.keys(TRAIN_MODES) as TrainMode[]).map((k) => [k, planFor(pos, m.lv, k)])) as Record<TrainMode, Setup["train"]>;
  const matched = (Object.keys(plans) as TrainMode[]).find((k) => sameTrain(plans[k], m.train));
  const n = usedSlots(m.train), shown = n ? m.train : plans.ovr;
  return (
    <>
      <div className="flex gap-4 items-start pt-3">
        <PlayerCard className="sq-recocard" spid={m.face ?? m.spid} name={card.name} pos={pos} ovr={p.ovr ?? 0} lv={m.lv} pay={a?.pay ?? null} season={season(card)} />
        <div className="min-w-0 flex-1">
          <p className="text-mute text-[14px]">{pos}에 놓은 선수</p>
          <h2 className="text-[21px] font-bold leading-snug break-keep">{card.name}</h2>
          <p className="text-mute text-[14px] num">OVR {p.ovr ?? "-"} · 세팅 {setCount(m)}/{setMax(m.lv)} · 집훈 {n}/{trainingSlots(m.lv)}</p>
          <p className="text-[14px]">{m.lv}강 시세 {p.price.price === null ? <span className="text-mute">없음 ({p.price.reason})</span> : <b className="num text-amber">{bigNum(p.price.price)} BP</b>}</p>
          <div className="mt-2"><LvBadge lv={m.lv} open={p.lvOpen} onToggle={p.toggleLv} /></div>
        </div>
      </div>
      {p.flash && <p className="mt-2 text-[14px] text-amber">{p.flash}</p>}
      {p.lvOpen && <LvGrid lv={m.lv} onPick={p.setLv} />}

      <div className="sq-acts mt-4" role="group" aria-label={`${card.name} 세팅`}>
        {([["stat", "능력치"], ["face", "미페"], ["trait", "특성"], ["gold", "신규특성"], ["coach", "훈련코치"], ["train", "집중훈련"]] as [Tab, string][]).map(([t, l]) => (
          <button type="button" key={t} disabled={!a} onClick={() => p.open(t)}>{l}</button>
        ))}
        <button type="button" onClick={p.swap}>바꾸기</button>
        <button type="button" onClick={p.move}>자리 이동</button>
        <button type="button" className="warn" onClick={p.remove}>빼기</button>
      </div>
      {!a && <p className="mt-2 text-[14px] text-mute">이 카드는 능력치를 아직 모으지 않아서 설정을 열 수 없어요.</p>}

      <section>
        <h3>고유 특성 <small>이 카드가 원래 가진 것</small> <Basis k="off" /></h3>
        <div className="flex flex-wrap gap-1.5">{(a?.traits ?? []).length ? a!.traits.map((t) => <span key={t} className="picon" title={`고유 특성: ${t}${TRAIT_DESC[t] ? ` — ${TRAIT_DESC[t][0]}` : ""}`}><TraitIcon name={t} px={30} /></span>) : <span className="text-mute">없음</span>}</div>
      </section>

      <section>
        <h3>획득 특성 <small>{p.pref === "pub" ? `${pos} 5강 획득 순위` : `${pos} 감독모드 랭커 카드`}</small> <Basis k={p.pref === "pub" ? "off" : "agg"} /></h3>
        <div className="mb-2"><PrefSeg v={p.pref} set={p.setPref} /></div>
        <div className="flex items-center gap-1.5 mb-3"><span className="text-[13px] text-mute w-[64px]">지금 칸</span>
          <Cell v={m.c11} title="11강 특성" lock={!open11} /><Cell v={m.gold} title="신규특성" lock={false} /><Cell v={m.trait} title="특성" lock={false} /></div>
        {p.pref === "pub" && h && !h.ok ? <p className="text-mute">{h.reason} 특성 탭에서 직접 골라 주세요.</p>
          : !rows ? <p className="text-mute">불러오는 중이에요.</p>
          : rows.length === 0 ? <p className="text-mute">{p.pref === "pub" ? "넥슨 코치헬퍼에 이 자리 특성 데이터가 없어요." : "감독모드 랭커 데이터를 아직 모으지 못했어요."}</p> : (
          <>
            <ol>
              {rows.filter((r) => !own.includes(r.name)).slice(0, 3).map((r) => { const on = m.trait === r.name; return (
                <li key={r.name} className="sq-rrow">
                  <b className="flex items-center gap-2 min-w-0"><TraitIcon name={r.name} px={24} /><span className="truncate">{r.name}</span></b>
                  <span className="flex items-center gap-2"><span className="sq-rate"><i style={{ "--w": `${r.pct}%` } as React.CSSProperties} />{r.pct}%</span>
                    <button type="button" className={`abtn ${on ? "on" : ""}`} disabled={!a} onClick={() => p.patch({ trait: on ? null : r.name })} aria-label={`${r.name} ${on ? "빼기" : "특성 칸에 적용"}`}>{on ? "적용됨 ✕" : "적용"}</button></span>
                  {TRAIT_DESC[r.name] && <p>{TRAIT_DESC[r.name][0]}</p>}
                </li>); })}
            </ol>
            {rows.some((r) => own.includes(r.name)) && <p className="note opacity-70">이미 있음(추천에서 뺐어요): {rows.filter((r) => own.includes(r.name)).map((r) => r.name).join(", ")}</p>}
          </>
        )}
        {p.pref === "pub" ? h?.ok && <HelperNote h={h} /> : rk?.total ? <p className="note">감독모드 랭커 카드 {rk.total}장이 원래 가진 특성을 센 값이에요.</p> : null}
      </section>

      <section>
        <h3>훈련코치 <small>{p.pref === "pub" ? `${pos} 1위 조합` : "감독모드"}</small> <Basis k={p.pref === "pub" ? "off" : "none"} /></h3>
        <div className="flex items-center gap-1.5"><span className="text-[13px] text-mute w-[64px]">지금 칸</span>
          {m.coach.map((v, i) => <Cell key={i} v={v} title={`훈련코치 ${i + 1}`} lock={false} />)}</div>
        {p.pref === "mgr" ? <p className="note">{NO_MGR}</p> : !h ? <p className="note">넥슨 코치헬퍼에서 받는 중이에요.</p> : !h.ok ? <p className="note">{h.reason} 직접 골라 주세요.</p> : !combo ? <p className="note">넥슨 코치헬퍼에 이 자리 조합 데이터가 없어요.</p> : (
          <div className="flex items-center gap-1.5 mt-2"><span className="text-[13px] text-mute w-[64px] num">1위 {Math.round(combo.ratio * 1000) / 10}%</span>
            {combo.names.map((t) => <Cell key={t} v={t} title="추천 훈련코치" lock={false} />)}
            {combo.names.every((t) => m.coach.includes(t)) ? <span className="tag own ml-auto">적용됨</span>
              : <button type="button" className="abtn ml-auto" disabled={!a} onClick={() => p.patch((x) => coachPatch(x, [...combo.names, null, null, null].slice(0, 3)))}>이 조합 적용</button>}</div>
        )}
        <button type="button" className="btn ghost mt-2 w-full" disabled={!a} onClick={() => p.open("coach")}>훈련코치 고르기</button>
      </section>

      <section>
        <h3>집중훈련 체감 추천 <small>기준을 누르면 그 배분으로 바뀌어요</small> <Basis k="un" /></h3>
        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="집중훈련 기준 적용">
          {(Object.keys(TRAIN_MODES) as TrainMode[]).map((k) => (
            <button type="button" key={k} className="sq-mode" aria-pressed={matched === k} disabled={!a} onClick={() => p.train(plans[k])}>
              <span className="text-[13px] font-bold">{TRAIN_MODES[k].name}</span>
              <span className="num text-[20px] leading-none">{at(plans[k]) ?? "-"}</span>
              {matched === k && <span className="text-[11px] text-amber">적용됨</span>}
            </button>
          ))}
          <button type="button" className="sq-mode" aria-pressed={!matched && n > 0} disabled={!a} onClick={() => p.open("train")}>
            <span className="text-[13px] font-bold">수동</span>
            <span className="num text-[20px] leading-none">{at(m.train) ?? "-"}</span>
            {n > 0 && !matched && <span className="text-[11px] text-amber">적용됨</span>}
          </button>
        </div>
        {a && (
          <>
            <p className="mt-3 text-[13px] text-mute">{matched ? `${TRAIN_MODES[matched].name} 적용됨` : n ? "직접 넣은 배분(수동)" : "아직 안 넣었어요. OVR 집중이면 이렇게 넣어요"}</p>
            <div className="sq-focus mt-1">{Object.entries(shown).filter(([, v]) => (v ?? 0) > 0).map(([k, v]) => <span key={k}>{k}<b className="num">+{v}</b></span>)}</div>
            <p className="note">{pos} OVR {at({}) ?? "-"} → {at(shown) ?? "-"}. {matched ? TRAIN_MODES[matched].why : n ? "직접 고른 배분이에요. 수동을 누르면 선수 창 표에서 +/−로 고쳐요." : TRAIN_MODES.ovr.why}</p>
          </>
        )}
      </section>
      <button type="button" onClick={p.close} className="btn ghost mt-4 w-full lg:hidden">선택 풀기</button>
    </>
  );
}
