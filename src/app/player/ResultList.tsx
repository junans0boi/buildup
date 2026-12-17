"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ClassBadge } from "@/components/ClassBadge";
import { AddToCompare } from "@/components/CompareBasket";
import { priceKey, usePrices, type PriceMap } from "@/components/Price";
import { bp } from "@/lib/format";
import { MAX_LV, posKind, statTone, type Position } from "@/lib/player/ability";
import { detailHref, noColors, slotOvr, slotStat } from "@/lib/player/compare";
import { playerImageUrl } from "@/lib/player/search";
import type { StatName } from "@/lib/ovr";
import s from "./list.module.css";

export interface ListCard {
  spid: number; name: string; className: string | null; classImg: string | null; pos: Position | null;
  stats: Record<StatName, number> | null; positionOvr: Record<string, number>;
  pay: number | null; height: number | null; weight: number | null; footLeft: number | null; footRight: number | null;
}

/**
 * 검색 결과 한 줄 목록. fcgg·fc-info·토마스 스튜디오 3곳이 모두 카드 한 장을 한 줄(사진·시즌·이름·포지션·OVR·급여)로 보여 준다.
 * 줄마다 강화만 바꿀 수 있다(fcgg·fc-info의 강화 칸). 적응도·팀컬러는 상세에서 고른다.
 * 시세는 화면에 들어온 줄만 묻는다(오늘 캐시는 바로, 없으면 하루 상한·간격 안에서 차례로). 스크롤하지 않은 줄은 상한을 쓰지 않는다.
 */
export function ResultList({ cards, lv, adapt, stat }: { cards: ListCard[]; lv: number; adapt: number; stat: StatName | null }) {
  const [want, setWant] = useState<string[]>([]);
  const need = useCallback((k: string) => setWant((w) => (w.includes(k) ? w : [...w, k])), []);
  const prices = usePrices(want.map((k) => k.split(".").map(Number) as [number, number]));
  return (
    <ol className={s.list}>
      <li aria-hidden="true" className={s.head}>
        <span>선수</span><span className="text-right">OVR</span><span>급여 · 키 · 몸무게 · 발</span><span className="text-right">시세</span><span>강화</span><span />
      </li>
      {cards.map((c) => <li key={c.spid}><Row c={c} lv0={lv} adapt={adapt} stat={stat} prices={prices} need={need} /></li>)}
    </ol>
  );
}

function Row({ c, lv0, adapt, stat, prices, need }: { c: ListCard; lv0: number; adapt: number; stat: StatName | null; prices: PriceMap; need: (k: string) => void }) {
  const [lv, setLv] = useState(lv0);
  const box = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const set = { lv, adapt, effects: [] };
  const ovr = c.stats && c.pos ? slotOvr(c.stats, c.positionOvr, c.pos, set) : null;
  const sv = c.stats && stat ? slotStat(c.stats, stat, set) : null;
  const key = priceKey(c.spid, lv);
  useEffect(() => { if (seen) need(key); }, [seen, key, need]);
  const v = prices[key];
  return (
    <article ref={box} className={s.row}>
      <span className={s.face}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={playerImageUrl(c.spid)} alt="" loading="lazy" />
      </span>
      <div className={s.who}>
        <Link href={detailHref(c.spid, lv, adapt, noColors())} className={s.name}><ClassBadge name={c.className} img={c.classImg} /><span className="truncate">{c.name}</span></Link>
        {c.pos && <span className={`pos ${posKind(c.pos)} ${s.posChip}`}>{c.pos}</span>}
      </div>
      <div className={s.ovr}>
        {ovr !== null ? <b className={statTone(ovr).cls}>{ovr}</b> : <span className="mute text-[13px]">수집 전</span>}
        {sv !== null && stat && <small className="mute">{stat} {sv}</small>}
      </div>
      <p className={s.meta}>
        {c.pay !== null && <span>급여 <b className="num">{c.pay}</b></span>}
        {c.height !== null && <span>{c.height}cm {c.weight ?? "–"}kg</span>}
        {c.footLeft !== null && <span>L{c.footLeft} / R{c.footRight ?? "–"}</span>}
      </p>
      <span className={s.price}>
        {v === undefined || (v.price === null && v.wait) ? <span className="mute">…</span>
          : v.price !== null ? <b className="num">{bp(v.price)}</b>
          : <span className="mute">{v.reason}</span>}
      </span>
      <label className={s.lv}>
        <span className="sr-only">{c.name} 강화</span>
        <select value={lv} onChange={(e) => setLv(Number(e.target.value))}>
          {Array.from({ length: MAX_LV }, (_, i) => <option key={i} value={i + 1}>{i + 1}강</option>)}
        </select>
      </label>
      <AddToCompare spid={c.spid} lv={lv} compact className={s.cmp} />
    </article>
  );
}
