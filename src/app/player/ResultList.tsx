"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ClassBadge } from "@/components/ClassBadge";
import { AddToCompare } from "@/components/CompareBasket";
import { priceKey } from "@/components/Price";
import { bp } from "@/lib/format";
import { cachedPricesOf, type PriceView } from "@/lib/price/actions";
import { gbClass, MAX_LV, posKind, statTone, type Position } from "@/lib/player/ability";
import { detailHref, MAX_ADAPT, noColors, settingOf, slotOvr, type SlotColors } from "@/lib/player/compare";
import { playerImageUrl } from "@/lib/player/search";
import type { StatName } from "@/lib/ovr";
import type { ColorRow } from "@/lib/teamcolor/real";
import { ColorSelect } from "./compare/Compare";
import { CardPrice } from "./[spid]/CardPrice";
import s from "./player.module.css";

export interface ListCard {
  spid: number; name: string; className: string | null; classImg: string | null; pos: Position | null;
  stats: Record<StatName, number> | null; positionOvr: Record<string, number>; own: ColorRow[];
  pay: number | null; height: number | null; weight: number | null; footLeft: number | null; footRight: number | null;
}

const SEL = "min-h-[40px] w-full rounded-md bg-stand2 border border-[#33445C] px-1.5 text-[15px] text-chalk";

/**
 * 검색 결과 카드 목록. 카드마다 강화·적응도·팀컬러를 바꾸면 그 카드의 실제 OVR만 다시 계산한다(src/lib/teamcolor/real.ts).
 * shortcut: 목록에서는 오늘 캐시에 있는 시세만 보여 준다. 카드마다 데이터센터에 물으면 하루 상한(500)을 금방 써서, 없으면 "시세 보기"를 눌러 1건씩 묻는다. 상한이 넉넉해지면 usePrices로 바꾼다.
 */
export function ResultList({ cards, enhance, lv, adapt }: { cards: ListCard[]; enhance: ColorRow[]; lv: number; adapt: number }) {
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
    <ol className={s.cards}>
      {cards.map((c) => <li key={c.spid}><Card c={c} enhance={enhance} lv0={lv} adapt0={adapt} prices={prices} need={need} /></li>)}
    </ol>
  );
}

function Card({ c, enhance, lv0, adapt0, prices, need }: { c: ListCard; enhance: ColorRow[]; lv0: number; adapt0: number; prices: Record<string, PriceView | null>; need: (k: string) => void }) {
  const [lv, setLv] = useState(lv0);
  const [adapt, setAdapt] = useState(adapt0);
  const [tc, setTc] = useState<SlotColors>(noColors);
  const [liveLv, setLiveLv] = useState<number | null>(null);
  const rows = useMemo(() => new Map([...c.own, ...enhance].map((r) => [r.id, r])), [c.own, enhance]);
  const set = settingOf({ lv, adapt, tc }, rows);
  const ovr = c.stats && c.pos ? slotOvr(c.stats, c.positionOvr, c.pos, set) : null;
  const key = priceKey(c.spid, lv);
  useEffect(() => need(key), [key, need]);
  const cached = prices[key];
  return (
    <article className={s.card}>
      <span className={s.cface}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={playerImageUrl(c.spid)} alt="" loading="lazy" />
      </span>
      <div className="min-w-0 grid gap-1 content-start">
        <div className="flex items-end gap-2.5">
          {ovr !== null && c.pos ? (
            <>
              <b className={`${s.o} ${statTone(ovr).cls} !text-[34px]`}>{ovr}</b>
              <span className="pb-0.5 text-[13px] mute leading-tight">
                <span className={`pos ${posKind(c.pos)}`}>{c.pos}</span>{lv > 1 && <span className={`grade gb ${gbClass(lv)} ml-1`}>{lv}강</span>}
                <span className="block mt-0.5">주 포지션 OVR, {lv}강·적응도 {adapt}{set.effects.length ? "·팀컬러" : ""}</span>
              </span>
            </>
          ) : <span className="mute text-[14px]">능력치 수집 전 카드예요</span>}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <Link href={detailHref(c.spid, lv, adapt, tc)} className={`${s.t} ${s.stretch}`}><ClassBadge name={c.className} img={c.classImg} />{c.name}</Link>
          <span className={`${s.above} text-[14px]`}>
            {liveLv === lv ? <CardPrice spid={c.spid} lv={lv} />
              : cached === undefined ? <span className="mute">시세 확인 중…</span>
              : cached === null ? <button type="button" className={`${s.link} min-h-[32px]`} onClick={() => setLiveLv(lv)}>{lv}강 시세 보기</button>
              : cached.price !== null ? <span>{lv}강 시세 <b className="num">{bp(cached.price)}</b></span>
              : <span className="mute">{lv}강 시세 {cached.reason}</span>}
          </span>
        </div>
        {c.stats && (
          <p className="mute text-[14px] flex flex-wrap gap-x-3">
            <span>{c.height ?? "–"}cm {c.weight ?? "–"}kg</span>
            <span>양발 L{c.footLeft ?? "–"} / R{c.footRight ?? "–"}</span>
            {c.pay !== null && <span>급여 {c.pay}</span>}
          </p>
        )}
      </div>
      <div className={`${s.above} ${s.cctl}`}>
        <label>강화
          <select className={SEL} value={lv} onChange={(e) => setLv(Number(e.target.value))}>
            {Array.from({ length: MAX_LV }, (_, i) => <option key={i} value={i + 1}>{i + 1}강</option>)}
          </select>
        </label>
        <label>적응도
          <select className={SEL} value={adapt} onChange={(e) => setAdapt(Number(e.target.value))}>
            {Array.from({ length: MAX_ADAPT }, (_, i) => <option key={i} value={i + 1}>{i + 1}단계 (+{i})</option>)}
          </select>
        </label>
        <ColorSelect label="소속 팀컬러" value={tc.aff} rows={c.own.filter((r) => r.category === "affiliation")} onChange={(v) => setTc({ ...tc, aff: v })} />
        <ColorSelect label="특성 팀컬러" value={tc.feat} rows={c.own.filter((r) => r.category === "feature")} onChange={(v) => setTc({ ...tc, feat: v })} />
        <ColorSelect label="강화 팀컬러" value={tc.enh} rows={enhance} onChange={(v) => setTc({ ...tc, enh: v })} note={(r) => (r.minGrade! > lv ? ` · ${r.minGrade}강부터` : "")} />
        <div className="self-end"><AddToCompare spid={c.spid} lv={lv} compact className="chip w-full" /></div>
      </div>
    </article>
  );
}
