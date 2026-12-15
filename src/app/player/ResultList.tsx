"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ClassBadge } from "@/components/ClassBadge";
import { AddToCompare } from "@/components/CompareBasket";
import { priceKey } from "@/components/Price";
import { bp } from "@/lib/format";
import { cachedPricesOf, type PriceView } from "@/lib/price/actions";
import { MAX_LV, posKind, statTone, type Position } from "@/lib/player/ability";
import { detailHref, noColors, slotOvr, slotStat } from "@/lib/player/compare";
import { playerImageUrl } from "@/lib/player/search";
import type { StatName } from "@/lib/ovr";
import { CardPrice } from "./[spid]/CardPrice";
import s from "./list.module.css";

export interface ListCard {
  spid: number; name: string; className: string | null; classImg: string | null; pos: Position | null;
  stats: Record<StatName, number> | null; positionOvr: Record<string, number>;
  pay: number | null; height: number | null; weight: number | null; footLeft: number | null; footRight: number | null;
}

/**
 * 검색 결과 한 줄 목록. fcgg·fc-info·토마스 스튜디오 3곳이 모두 카드 한 장을 한 줄(사진·시즌·이름·포지션·OVR·급여)로 보여 준다.
 * 줄마다 강화만 바꿀 수 있다(fcgg·fc-info의 강화 칸). 적응도·팀컬러는 상세에서 고른다.
 * shortcut: 목록에서는 오늘 캐시에 있는 시세만 보여 준다. 카드마다 데이터센터에 물으면 하루 상한(500)을 금방 써서, 없으면 "시세 보기"를 눌러 1건씩 묻는다. 상한이 넉넉해지면 usePrices로 바꾼다.
 */
export function ResultList({ cards, lv, adapt, stat }: { cards: ListCard[]; lv: number; adapt: number; stat: StatName | null }) {
  const [prices, setPrices] = useState<Record<string, PriceView | null>>({});
  const [want, setWant] = useState<string[]>([]);
  const asked = useRef(new Set<string>());
  const need = useCallback((k: string) => setWant((w) => (w.includes(k) ? w : [...w, k])), []);
  useEffect(() => {
    const todo = want.filter((k) => !asked.current.has(k));
    if (!todo.length) return;
    for (const k of todo) asked.current.add(k);
    cachedPricesOf(todo.map((k) => k.split(".").map(Number) as [number, number]))
      .then((r) => setPrices((p) => ({ ...p, ...Object.fromEntries(todo.map((k) => [k, r[k] ?? null])) })))
      .catch(() => setPrices((p) => ({ ...p, ...Object.fromEntries(todo.map((k) => [k, null])) })));
  }, [want]);
  return (
    <ol className={s.list}>
      <li aria-hidden="true" className={s.head}>
        <span>선수</span><span className="text-right">OVR</span><span>급여 · 키 · 몸무게 · 발</span><span className="text-right">시세</span><span>강화</span><span />
      </li>
      {cards.map((c) => <li key={c.spid}><Row c={c} lv0={lv} adapt={adapt} stat={stat} prices={prices} need={need} /></li>)}
    </ol>
  );
}

function Row({ c, lv0, adapt, stat, prices, need }: { c: ListCard; lv0: number; adapt: number; stat: StatName | null; prices: Record<string, PriceView | null>; need: (k: string) => void }) {
  const [lv, setLv] = useState(lv0);
  const [liveLv, setLiveLv] = useState<number | null>(null);
  const set = { lv, adapt, effects: [] };
  const ovr = c.stats && c.pos ? slotOvr(c.stats, c.positionOvr, c.pos, set) : null;
  const sv = c.stats && stat ? slotStat(c.stats, stat, set) : null;
  const key = priceKey(c.spid, lv);
  useEffect(() => need(key), [key, need]);
  const cached = prices[key];
  return (
    <article className={s.row}>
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
        {liveLv === lv ? <CardPrice spid={c.spid} lv={lv} />
          : cached === undefined ? <span className="mute">…</span>
          : cached === null ? <button type="button" className={s.link} onClick={() => setLiveLv(lv)}>시세 보기</button>
          : cached.price !== null ? <b className="num">{bp(cached.price)}</b>
          : <span className="mute">{cached.reason}</span>}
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
