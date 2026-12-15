"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { PlayerCard } from "@/components/PlayerCard";
import { priceKey, PriceSource, usePrices } from "@/components/Price";
import type { TeamColor } from "@/lib/datacenter/parse";
import { bp } from "@/lib/format";
import type { OvrPosition, Stats } from "@/lib/ovr";
import { compareHref, NONE, type ColorPick, type SlotColors } from "@/lib/player/compare";
import { squadLink } from "@/lib/record/lineup";
import { afterSwap, effectsFor, type Active, type Choice } from "@/lib/teamcolor/active";
import { enhanceBonus } from "@/lib/player/ability";
import { breakdown, MAX_ADAPT, minGradeFor, OWN_ADAPT, realOvr, type ColorRow, type Setting } from "@/lib/teamcolor/real";

/** 켜진 효과 → 비교 화면 주소의 팀컬러. */
const slotColors = (choice: Choice, s: Setting): SlotColors => {
  const pick = (a: Active | null): ColorPick => {
    const e = a && s.effects.find((x) => x.id === a.id);
    return e ? [e.id, e.level] : NONE;
  };
  return { aff: pick(choice.affiliation), feat: pick(choice.feature), enh: pick(choice.enhance) };
};

/** 지금 선수 적응도: 선수별로 이 브라우저에 기억한다. 같은 화면의 선수 카드와 교체 후보가 같은 값을 본다. 기본 OWN_ADAPT. */
const adaptKey = (spid: number) => `buildup.adapt.${spid}`;
const ADAPT_EVENT = "buildup-adapt";
const subscribe = (cb: () => void) => {
  window.addEventListener(ADAPT_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(ADAPT_EVENT, cb); window.removeEventListener("storage", cb); };
};
function useAdapt(spid: number): [number, (v: number) => void] {
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(adaptKey(spid)), () => null);
  const n = Number(raw);
  const v = raw !== null && Number.isInteger(n) && n >= 1 && n <= MAX_ADAPT ? n : OWN_ADAPT;
  return [v, (x) => { localStorage.setItem(adaptKey(spid), String(x)); window.dispatchEvent(new Event(ADAPT_EVENT)); }];
}

/** 바꿀 선수 카드. 큰 숫자를 교체 후보와 같은 실제 OVR(강화 + 적응도 + 팀컬러)로 보여 준다. */
export function NowCard({ player, pos, posName, choice, pay, season }: {
  player: { spid: number; grade: number; name: string; stats: Stats | null; ovr1: number | null; teamColors: TeamColor[] | null };
  pos: OvrPosition | null;
  posName: string;
  choice: Choice;
  pay: number | null;
  season?: { name: string | null; img: string | null };
}) {
  const [adapt] = useAdapt(player.spid);
  const now: Setting = { lv: player.grade, adapt, effects: effectsFor(player, player.grade, choice) };
  const ovr = (pos && player.stats ? realOvr(player.stats, pos, now) : null) ?? (player.ovr1 === null ? null : player.ovr1 + enhanceBonus(player.grade));
  return (
    <div title={player.ovr1 === null ? undefined : breakdown(player.ovr1, now)}>
      <PlayerCard size="sm" spid={player.spid} name={player.name} pos={pos ?? posName} ovr={ovr ?? 0} lv={player.grade} pay={pay} season={season} href={`/player/${player.spid}`} className={ovr === null ? "rc-noovr" : ""} />
    </div>
  );
}

export interface SwapCard {
  spid: number;
  name: string;
  /** 1강 세부 능력치. 데이터센터에 없으면 null. */
  stats: Stats | null;
  /** 그 자리 1강 OVR(툴팁용) */
  ovr1: number | null;
  pay: number | null;
  teamColors: TeamColor[] | null;
  season?: { name: string | null; img: string | null };
  /** 지표 줄(예: "패스 성공률 96.7% (랭커 20경기 평균, …)") */
  note: string;
}

/**
 * 대체 후보(PLAN 17단계 4): 후보마다 "지금 선수 실제 OVR 이상이 되는 최소 강화"(새 카드는 적응도 1)를 계산하고,
 * 그 강화 시세와 지금 선수 시세만 바로 받는다(바꿀 선수 1건 + 후보 최대 3건).
 */
export function SwapCandidates({ player, pos, choice, colorRow, cards, lineup, formation, positionNames }: {
  player: { spid: number; grade: number; name: string; stats: Stats | null; ovr1: number | null; teamColors: TeamColor[] | null };
  pos: OvrPosition | null;
  choice: Choice;
  /** 적용 소속 팀컬러 표(교체 뒤 인원·단계 표시용) */
  colorRow: ColorRow | null;
  cards: SwapCard[];
  lineup: { spId: number; position: number; grade: number }[];
  formation?: string;
  positionNames: Record<number, string>;
}) {
  const [adapt, setAdapt] = useAdapt(player.spid);
  const now: Setting = { lv: player.grade, adapt, effects: effectsFor(player, player.grade, choice) };
  const target = pos && player.stats ? realOvr(player.stats, pos, now) : null;
  const found = cards.map((c) => {
    const at = (lv: number): Setting => ({ lv, adapt: 1, effects: effectsFor(c, lv, choice) });
    const mg = target !== null && c.stats && pos ? minGradeFor(c.stats, pos, target, at) : null;
    return { c, mg, setting: mg ? at(mg.lv) : null };
  });
  const prices = usePrices([[player.spid, player.grade], ...found.flatMap(({ c, mg }) => (mg ? [[c.spid, mg.lv] as [number, number]] : []))]);
  const mine = prices[priceKey(player.spid, player.grade)];

  return (
    <div className="mt-3">
      <p>
        {player.name} {player.grade}강 실제 OVR{" "}
        {target === null ? <span className="text-mute">계산할 수 없어요(능력치 미수집).</span> : <b className="num" title={breakdown(player.ovr1, now)}>{target}</b>}
        {" · "}
        <label>적응도{" "}
          <select className="min-h-11" value={adapt} onChange={(e) => setAdapt(Number(e.target.value))}>
            {Array.from({ length: MAX_ADAPT }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </label>
        {" · 시세 "}{!mine || (mine.price === null && mine.wait) ? <span className="text-mute">받는 중…</span> : mine.price === null ? <span className="text-mute">{mine.reason}</span> : <b className="num">{bp(mine.price)}</b>}
      </p>
      <p className="text-mute">지금 선수 적응도는 오래 쓴 선수 기준 {OWN_ADAPT}로 두고 이 브라우저에 기억해요. 후보는 새로 사는 카드라 적응도 1로, 이 실제 OVR 이상이 되는 가장 낮은 강화를 보여 드려요. 숫자에 마우스를 올리면 내역이 보여요.</p>
      <ul className="mt-3 grid sm:grid-cols-3 gap-x-4 gap-y-6">
        {found.map(({ c, mg, setting }) => {
          const lv = mg?.lv ?? 1;
          const p = mg ? prices[priceKey(c.spid, mg.lv)] : undefined;
          const diff = p?.price != null && mine?.price != null ? p.price - mine.price : null;
          const after = choice.affiliation && colorRow ? afterSwap(choice.affiliation, colorRow, player, c) : null;
          const href = squadLink(formation, lineup.map((x) => (x.spId === player.spid ? { ...x, spId: c.spid, grade: lv } : x)), (n) => positionNames[n] ?? "");
          return (
            <li key={c.spid} className="pt-4 space-y-2">
              <PlayerCard size="sm" spid={c.spid} name={c.name} pos={pos ?? "-"} ovr={mg?.ovr ?? 0} lv={lv} pay={c.pay} season={c.season} href={`/player/${c.spid}`} className={mg ? "" : "rc-noovr"} />
              <p>{c.note}</p>
              {target === null ? null : !mg ? (
                <p className="text-mute">{c.stats ? `13강으로도 ${target}에 못 미쳐요.` : "능력치를 아직 모아서 계산할 수 없어요."}</p>
              ) : (
                <p><b>{mg.lv}강</b>에서 실제 OVR <b className="num" title={breakdown(c.ovr1, setting!)}>{mg.ovr}</b>
                  {" · "}{!p || (p.price === null && p.wait) ? <span className="text-mute">시세 받는 중…</span> : p.price === null ? <span className="text-mute">{p.reason}</span>
                    : <><b className="num">{bp(p.price)}</b>{diff !== null && <span className={diff > 0 ? "text-warn" : "text-amber"}> (지금 선수보다 {diff > 0 ? "+" : "−"}{bp(Math.abs(diff))})</span>}</>}
                </p>
              )}
              {after && choice.affiliation && (
                <p className={after.level < choice.affiliation.effect.level ? "text-warn font-bold" : "text-mute"}>
                  교체 뒤 {choice.affiliation.name} {after.count}명 {after.level ? `${after.level}단계` : "꺼짐"}
                  {after.level < choice.affiliation.effect.level ? `(지금 ${choice.affiliation.effect.level}단계에서 내려가요)` : after.level > choice.affiliation.effect.level ? "(올라가요)" : "(유지)"}
                </p>
              )}
              <Link href={compareHref([{ spid: player.spid, lv: player.grade, adapt, pos, tc: slotColors(choice, now) }, { spid: c.spid, lv, adapt: 1, pos, tc: slotColors(choice, setting ?? { lv, adapt: 1, effects: [] }) }])} className="underline underline-offset-4 text-amber">지금 선수와 비교</Link>
              {mg && (href ? <Link href={href} className="btn ghost min-h-11">{lv}강으로 스쿼드메이커에서 열기</Link> : <p className="text-mute">{formation ?? "이"} 포메이션은 스쿼드메이커에 없어 바로 열 수 없어요.</p>)}
            </li>
          );
        })}
      </ul>
      <PriceSource views={Object.values(prices)} className="mt-3 text-mute" />
    </div>
  );
}
