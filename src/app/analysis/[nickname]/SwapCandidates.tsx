"use client";

import Link from "next/link";
import { useState } from "react";
import { PlayerCard } from "@/components/PlayerCard";
import { priceKey, PriceSource, usePrices, type PriceMap } from "@/components/Price";
import { closestGrade, MAX_CANDIDATES, MAX_PROBES, PRICE_BAND, type Probe } from "@/lib/analysis/improve";
import { bp } from "@/lib/format";
import { enhanceBonus } from "@/lib/player/ability";
import { squadLink } from "@/lib/record/lineup";

export interface SwapCard {
  spid: number;
  name: string;
  /** 그 자리 1강 OVR. 데이터센터에 없으면 null. */
  ovr1: number | null;
  pay: number | null;
  season?: { name: string | null; img: string | null };
  /** 지표 줄(예: "패스 성공률 96.7% (랭커 20경기 평균, …)") */
  note: string;
  keepsColor: boolean | null;
}

/**
 * 대체 후보와 금액대. "이 선수 바꾸기"를 눌러야 바꿀 선수의 지금 강화 시세와, 후보마다 그 금액에 가까운 강화를 찾는 시세만 받는다.
 * 후보 전체·전 강화를 한꺼번에 받지 않는다(요청 상한은 improve.ts MAX_PROBES).
 */
export function SwapCandidates({ player, pos, color, cards, lineup, formation, positionNames }: {
  player: { spid: number; grade: number; name: string };
  pos: string;
  color: { name: string } | null;
  cards: SwapCard[];
  lineup: { spId: number; position: number; grade: number }[];
  formation?: string;
  positionNames: Record<number, string>;
}) {
  const [on, setOn] = useState(false);
  const [keys, setKeys] = useState<[number, number][]>([]);
  const prices = usePrices(keys);
  const settled = (spid: number, g: number) => {
    const v = prices[priceKey(spid, g)];
    return v && !(v.price === null && v.wait) ? v : undefined;
  };
  const mine = on ? settled(player.spid, player.grade) : undefined;
  const target = mine?.price ?? null;
  const probes = new Map<number, Probe>(target === null ? [] : cards.map((c) => [c.spid, closestGrade(target, knownOf(prices, c.spid, settled), player.grade)]));
  // 새로 물을 강화가 생기면 키에 더한다(렌더 중 상태 갱신: 키가 늘 때만이라 한 번씩 멈춘다)
  const want: [number, number][] = on ? [[player.spid, player.grade], ...cards.flatMap((c) => { const p = probes.get(c.spid); return p && "ask" in p ? [[c.spid, p.ask] as [number, number]] : []; })] : [];
  const fresh = want.filter(([s, g]) => !keys.some(([a, b]) => a === s && b === g));
  if (fresh.length) setKeys([...keys, ...fresh]);

  return (
    <div className="mt-3">
      {!on ? (
        <button type="button" className="btn pri min-h-11" onClick={() => setOn(true)}>이 선수 바꾸기: 비슷한 금액대 강화 찾기</button>
      ) : (
        <p role="status">
          {player.name} {player.grade}강 시세{" "}
          {!mine ? <span className="text-mute">받는 중…</span> : mine.price === null ? <span className="text-mute">{mine.reason} 금액대를 맞추지 못해요.</span> : <b className="num">{bp(mine.price)}</b>}
          {target !== null && <span className="text-mute"> · 후보는 이 금액 ±{PRICE_BAND * 100}%에 가장 가까운 강화로 보여 드려요.</span>}
        </p>
      )}
      <ul className="mt-3 grid sm:grid-cols-3 gap-x-4 gap-y-6">
        {cards.map((c) => {
          const p = probes.get(c.spid);
          const found = p && "grade" in p ? p : null;
          const lv = found?.grade ?? 1;
          const href = found ? squadLink(formation, lineup.map((x) => (x.spId === player.spid ? { ...x, spId: c.spid, grade: lv } : x)), (n) => positionNames[n] ?? "") : null;
          return (
            <li key={c.spid} className="pt-4 space-y-2">
              <PlayerCard size="sm" spid={c.spid} name={c.name} pos={pos} ovr={c.ovr1 === null ? 0 : c.ovr1 + enhanceBonus(lv)} lv={lv} pay={c.pay} season={c.season} href={`/player/${c.spid}`} className={c.ovr1 === null ? "rc-noovr" : ""} />
              <p>{c.note}</p>
              <Link href={`/player/compare?ids=${player.spid},${c.spid}&g=${player.grade},${lv}&p=${pos},${pos}`} className="underline underline-offset-4 text-amber">지금 선수와 비교</Link>
              {color && <p className={c.keepsColor === false ? "text-warn font-bold" : "text-mute"}>{c.keepsColor === true ? `팀컬러 유지: ${color.name}` : c.keepsColor === false ? `팀컬러 깨짐: ${color.name} 소속이 아니에요` : `팀컬러(${color.name}) 정보 없음`}</p>}
              {on && (
                <p role="status">
                  {!p || "ask" in p ? <span className="text-mute">{target === null && mine ? "" : "알맞은 강화를 찾는 중…"}</span>
                    : "none" in p ? <span className="text-mute">거래된 시세가 없어 금액대를 맞추지 못했어요.</span>
                    : <><b>{p.grade}강 약 <span className="num">{bp(p.price)}</span></b>{!p.inBand && <span className="text-warn"> (±{PRICE_BAND * 100}% 안 강화 없음, 가장 가까운 값)</span>}</>}
                </p>
              )}
              {found && (href ? <Link href={href} className="btn ghost min-h-11">{found.grade}강으로 스쿼드메이커에서 열기</Link> : <p className="text-mute">{formation ?? "이"} 포메이션은 스쿼드메이커에 없어 바로 열 수 없어요.</p>)}
            </li>
          );
        })}
      </ul>
      {on && <PriceSource views={Object.values(prices)} className="mt-3 text-mute" />}
      {!on && <p className="mt-2 text-mute">누르면 {player.name}의 지금 강화 시세 1건과 후보마다 강화 시세를 최대 {MAX_PROBES}건(후보 {Math.min(cards.length, MAX_CANDIDATES)}명) 받아요.</p>}
    </div>
  );
}

function knownOf(prices: PriceMap, spid: number, settled: (spid: number, g: number) => PriceMap[string] | undefined) {
  const m = new Map<number, number | null>();
  for (const k of Object.keys(prices)) {
    const [s, g] = k.split(".").map(Number);
    if (s !== spid) continue;
    const v = settled(s, g);
    if (v) m.set(g, v.price);
  }
  return m;
}
