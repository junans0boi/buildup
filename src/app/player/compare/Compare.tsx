"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { basketHref, CompareTray, useBasket } from "@/components/CompareBasket";
import { PlayerCard } from "@/components/PlayerCard";
import { PriceSource, priceKey, usePrices } from "@/components/Price";
import { Term } from "@/components/Term";
import { TraitIcon } from "@/components/TraitIcon";
import { bp } from "@/lib/format";
import type { StatName } from "@/lib/ovr";
import { isPosition, MAX_LV, POSITIONS, STAT_GROUPS, statTone, type Position } from "@/lib/player/ability";
import { byWeight, compareHref, MAX_ADAPT, rowOf, settingOf, slotOvr, slotStat, type ColorPick, type CompareSlot } from "@/lib/player/compare";
import type { Ability, PlayerRow } from "@/lib/player/queries";
import type { TeamColor } from "@/lib/datacenter/parse";
import { breakdown, flatBonus, type ColorRow } from "@/lib/teamcolor/real";

type Card = { player: PlayerRow; ability: Ability | null; teamColors: TeamColor[] | null };
const range = (lo: number, hi: number) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const signed = (d: number) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : "±0");
const footName = (f: Ability["foot"]) => (f === "L" ? "왼발" : f === "R" ? "오른발" : "–");

/** 값 칸: 줄에서 가장 높으면 강조, 첫 카드와 차이. */
function Cell({ v, best, diff, tone }: { v: number | null; best: number | null; diff: number | null; tone?: boolean }) {
  if (v === null) return <td className="mute">–</td>;
  const top = best !== null && v === best;
  return (
    <td className={top ? "bg-[#2A2413]" : undefined}>
      <b className={`${tone ? statTone(v).cls : ""} ${top ? "underline decoration-amber decoration-2 underline-offset-4" : ""}`}>{v}</b>
      {diff !== null && <small className={`ml-1 ${diff > 0 ? "up" : diff < 0 ? "down" : "mute"}`}>{signed(diff)}</small>}
      {top && <span className="sr-only"> (가장 높음)</span>}
    </td>
  );
}

function Row({ label, values, tone, best = true }: { label: React.ReactNode; values: (number | null)[]; tone?: boolean; best?: boolean }) {
  const r = rowOf(values);
  return (
    <tr className="border-b border-rule">
      <th scope="row" className="py-1.5 pr-2 text-left font-medium mute">{label}</th>
      {values.map((v, i) => <Cell key={i} v={v} best={best ? r.best : null} diff={r.diff[i]} tone={tone} />)}
    </tr>
  );
}

function TextRow({ label, values }: { label: React.ReactNode; values: React.ReactNode[] }) {
  return (
    <tr className="border-b border-rule">
      <th scope="row" className="py-1.5 pr-2 text-left font-medium mute">{label}</th>
      {values.map((v, i) => <td key={i} className="py-1.5">{v}</td>)}
    </tr>
  );
}

const SEL = "min-h-[36px] w-full rounded-md bg-stand2 border border-[#33445C] px-1.5 text-[15px]";

/** 팀컬러 고르기 한 칸: 팀컬러마다 단계별 옵션("id.단계"). */
export function ColorSelect({ label, value, rows, onChange, note }: { label: React.ReactNode; value: ColorPick; rows: ColorRow[]; onChange: (v: ColorPick) => void; note?: (r: ColorRow) => string }) {
  if (rows.length === 0) return null;
  return (
    <label>{label}
      <select className={SEL} value={value.join(".")} onChange={(e) => onChange(e.target.value.split(".").map(Number) as ColorPick)}>
        <option value="0.0">없음</option>
        {rows.flatMap((r) => r.levels.map((l, i) => (
          <option key={`${r.id}.${i + 1}`} value={`${r.id}.${i + 1}`}>{r.name} {i + 1}단계({l.need}명{l.ovr ? `, 전체 +${l.ovr}` : ""}){note?.(r) ?? ""}</option>
        )))}
      </select>
    </label>
  );
}

export function Compare({ initial, cards, colors, missing }: { initial: CompareSlot[]; cards: Card[]; colors: ColorRow[]; missing: number }) {
  const rowsById = new Map(colors.map((r) => [r.id, r]));
  const enhanceRows = colors.filter((r) => r.category === "enhance" && r.minGrade !== null);
  const router = useRouter();
  const basket = useBasket();
  const [slots, setSlots] = useState<CompareSlot[]>(() =>
    initial.map((x) => {
      const a = cards.find((c) => c.player.spid === x.spid)?.ability;
      return { ...x, pos: x.pos ?? (isPosition(a?.position) ? a.position : null) };
    }),
  );
  const [weighted, setWeighted] = useState(false);
  const [priceOn, setPriceOn] = useState(false);
  const prices = usePrices(priceOn ? slots.map((x) => [x.spid, x.lv] as [number, number]) : []);

  // URL에 상태를 담아 새로 고침·공유해도 그대로. 서버를 다시 부르지 않게 history만 바꾼다
  useEffect(() => {
    if (slots.length) window.history.replaceState({ ...window.history.state }, "", compareHref(slots));
  }, [slots]);
  // 주소에 카드가 없으면 비교함에 담은 카드로 연다
  useEffect(() => {
    if (initial.length === 0 && missing === 0 && basket.length > 0) router.replace(basketHref(basket));
  }, [initial.length, missing, basket, router]);

  const set = (i: number, patch: Partial<CompareSlot>) => setSlots((ss) => ss.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const remove = (i: number) => setSlots((ss) => ss.filter((_, j) => j !== i));
  const rows = slots.map((x) => ({ slot: x, ...cards.find((c) => c.player.spid === x.spid)! }));

  if (rows.length === 0) {
    return (
      <div className="box p-5 space-y-2">
        {missing > 0 && <p className="text-warn">주소의 카드를 찾지 못했어요.</p>}
        <p>비교할 카드가 없어요. 선수 찾기에서 &ldquo;비교 담기&rdquo;를 누르거나 선수 상세에서 &ldquo;비교에 추가&rdquo;를 눌러 2~3장을 담아 주세요.</p>
        <Link href="/player" className="btn pri">선수 찾기</Link>
      </div>
    );
  }

  const setting = (x: CompareSlot) => settingOf(x, rowsById);
  const ovrOf = ({ slot: x, ability: a }: (typeof rows)[number]) => (a ? slotOvr(a.stats, a.positionOvr, x.pos, setting(x)) : null);
  const stat = (r: (typeof rows)[number], n: StatName) => (r.ability ? slotStat(r.ability.stats, n, setting(r.slot)) : null);
  const own = (r: (typeof rows)[number], category: ColorRow["category"]) => (r.teamColors ?? []).flatMap((t) => { const c = rowsById.get(t.id); return c && c.category === category ? [c] : []; });
  const statRow = (n: StatName, label: React.ReactNode = n) => <Row key={n} label={label} values={rows.map((r) => stat(r, n))} tone />;
  const firstPos = rows[0].slot.pos;
  const ordered = byWeight(STAT_GROUPS.flatMap((g) => g.stats), firstPos);
  const anyGk = rows.some((r) => r.slot.pos === "GK");
  const head = (label: string) => (
    <tr><th colSpan={rows.length + 1} scope="colgroup" className="pt-4 pb-1 text-left font-extrabold">{label}</th></tr>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="능력치 정렬" className="flex gap-2">
          <button type="button" className="chip" aria-pressed={!weighted} onClick={() => setWeighted(false)}>분류별</button>
          <button type="button" className="chip" aria-pressed={weighted} onClick={() => setWeighted(true)} disabled={!firstPos || firstPos === "SW"}>
            {firstPos && firstPos !== "SW" ? `${firstPos} OVR에 큰 능력치부터` : "포지션 가중치순"}
          </button>
        </div>
        <button type="button" className="btn" onClick={() => setPriceOn(true)} disabled={priceOn}>{priceOn ? "시세 받는 중·받음" : "이 강화로 시세 보기"}</button>
        {rows.length < 3 && <Link href="/player" className="underline underline-offset-4 text-amber min-h-[44px] inline-flex items-center">카드 더 담으러 가기</Link>}
      </div>
      <CompareTray className="mute text-[15px]" />
      {missing > 0 && <p className="text-warn text-[15px]">주소의 카드 {missing}장을 찾지 못해 뺐어요.</p>}

      <div className="box p-3 sm:p-5 overflow-x-auto">
        <table className="w-full text-center num text-[15px] [&_td]:px-1 [&_td]:py-1.5">
          <thead>
            <tr className="align-top">
              <th scope="col" className="w-[6.5em] text-left mute font-medium pt-2"><span className="sr-only">항목</span></th>
              {rows.map((r, i) => {
                const { slot: x, player: p, ability: a } = r;
                const posKeys = a ? POSITIONS.filter((k) => typeof a.positionOvr[k] === "number") : [];
                const ovr = ovrOf(r);
                return (
                  <th key={p.spid} scope="col" className="font-normal px-1 pb-2 min-w-[7.5em]">
                    <div className="pt-5 flex justify-center">
                      <PlayerCard size="sm" spid={p.spid} name={p.name} pos={x.pos ?? "–"} ovr={ovr ?? 0} lv={x.lv} pay={a?.pay} season={{ name: p.className, img: p.classImg }} href={`/player/${p.spid}${x.lv > 1 ? `?lv=${x.lv}` : ""}`} />
                    </div>
                    <div className="mt-2 grid gap-1 text-left text-[14px]">
                      <label>강화<select className={SEL} value={x.lv} onChange={(e) => set(i, { lv: Number(e.target.value) })}>{range(1, MAX_LV).map((n) => <option key={n} value={n}>{n}강</option>)}</select></label>
                      <label>적응도<select className={SEL} value={x.adapt} onChange={(e) => set(i, { adapt: Number(e.target.value) })}>{range(1, MAX_ADAPT).map((n) => <option key={n} value={n}>{n}단계 (+{n - 1})</option>)}</select></label>
                      {posKeys.length > 0 && (
                        <label>포지션<select className={SEL} value={x.pos ?? ""} onChange={(e) => set(i, { pos: e.target.value as Position })}>{posKeys.map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
                      )}
                      <ColorSelect label={<>소속 <Term name="팀컬러" /></>} value={x.tc.aff} rows={own(r, "affiliation")} onChange={(v) => set(i, { tc: { ...x.tc, aff: v } })} />
                      <ColorSelect label="특성 팀컬러" value={x.tc.feat} rows={own(r, "feature")} onChange={(v) => set(i, { tc: { ...x.tc, feat: v } })} />
                      <ColorSelect label="강화 팀컬러" value={x.tc.enh} rows={enhanceRows} onChange={(v) => set(i, { tc: { ...x.tc, enh: v } })} note={(c) => (c.minGrade! > x.lv ? ` · ${c.minGrade}강부터` : "")} />
                      <button type="button" className="min-h-[36px] underline underline-offset-4 mute" onClick={() => remove(i)} aria-label={`${p.name} 비교에서 빼기`}>빼기</button>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {head("기본")}
            <Row label={<><Term name="OVR" /> (고른 포지션)</>} values={rows.map(ovrOf)} tone />
            <TextRow label="더한 값" values={rows.map(({ slot: x, ability: a }) => <span key={x.spid} title={breakdown(a && x.pos ? a.positionOvr[x.pos] ?? null : null, setting(x))}>모든 능력치 +{flatBonus(setting(x))}{setting(x).effects.some((e) => Object.keys(e.stats).length) ? " · 세부 보너스" : ""}</span>)} />
            <Row label={<Term name="급여" />} values={rows.map((r) => r.ability?.pay ?? null)} best={false} />
            <Row label="키(cm)" values={rows.map((r) => r.ability?.height ?? null)} />
            <Row label="몸무게(kg)" values={rows.map((r) => r.ability?.weight ?? null)} best={false} />
            <TextRow label="주발" values={rows.map((r) => footName(r.ability?.foot ?? null))} />
            <Row label="약발(1~5)" values={rows.map(({ ability: a }) => (a?.foot === "L" ? a.footRight : a?.foot === "R" ? a.footLeft : null))} />
            <TextRow label={<Term name="특성" />} values={rows.map((r) => (r.ability ? (r.ability.traits.length ? <span className="text-[13px] leading-snug flex flex-col gap-0.5">{r.ability.traits.map((t) => <span key={t} className="inline-flex items-center gap-1"><TraitIcon name={t} px={20} tile={false} />{t}</span>)}</span> : <span className="mute">없음</span>) : "–"))} />
            {priceOn && (
              <TextRow label={<Term name="BP" />} values={rows.map(({ slot: x }) => {
                const v = prices[priceKey(x.spid, x.lv)];
                return !v || (v.price === null && v.wait) ? <span className="mute">받는 중…</span> : v.price === null ? <span className="mute text-[13px]">{v.reason}</span> : <b>{bp(v.price)}</b>;
              })} />
            )}

            {weighted ? (
              <>
                {head(`${firstPos} OVR 가중치 큰 순 (첫 카드 포지션 기준)`)}
                {ordered.filter((o) => o.weight > 0).map((o) => statRow(o.stat, <>{o.stat} <small className="mute">{o.weight}%</small></>))}
                {head("OVR에 안 들어가는 능력치")}
                {ordered.filter((o) => o.weight === 0).map((o) => statRow(o.stat))}
              </>
            ) : (
              STAT_GROUPS.filter((g) => anyGk || g.label !== "GK").map((g) => (
                <Fragment key={g.label}>{head(g.label)}{g.stats.map((n) => statRow(n))}</Fragment>
              ))
            )}
          </tbody>
        </table>
        {!weighted && !anyGk && <p className="mute text-[14px] mt-2">GK 능력치는 GK 포지션을 고른 카드가 있을 때만 보여 드려요.</p>}
      </div>
      <p className="mute text-[15px]">
        넥슨 데이터센터의 1강·팀컬러 없음 능력치에 강화(누적 보정)·적응도(단계당 +1)·고른 팀컬러 단계의 전체·세부 보너스를 더하고, 포지션 가중치로 OVR을 다시 계산했어요(데이터센터 계산과 같은 방식). 강화 팀컬러는 카드 강화가 조건 이상일 때만 더해요. &ldquo;더한 값&rdquo;에 마우스를 올리면 내역이 보여요.
      </p>
      {priceOn && <PriceSource views={rows.map(({ slot: x }) => prices[priceKey(x.spid, x.lv)]).filter(Boolean)} className="mute text-[15px]" />}
    </div>
  );
}
