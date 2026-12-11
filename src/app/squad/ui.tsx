"use client";

/* 스쿼드메이커 화면 조각들이 같이 쓰는 작은 것들 */
import { useEffect, useState } from "react";
import type { OvrPosition } from "@/lib/ovr";
import { enhanceBonus, posKind } from "@/lib/player/ability";
import type { SquadCard } from "@/lib/squad/queries";
import { trainDelta, traitIcon, type Setup } from "@/lib/squad/setup";
import { cardFaces, rankerTraits } from "./actions";
import { photoFallback, photoRef } from "@/components/PlayerCard";

export type Member = { spid: number; lv: number } & Setup;

/** 강화 색 이름(squad.css .g0~.g4). 1 회색, 2~4 동, 5~7 은, 8~10 금, 11+ 백금(카드 금속색과 같음). */
export const gcls = (lv: number) => (lv >= 11 ? "g4" : lv >= 8 ? "g3" : lv >= 5 ? "g2" : lv >= 2 ? "g1" : "g0");
export const lcls = (pos: string) => posKind(pos);
export const short = (n: string) => (n.length > 6 ? n.split(" ").slice(-1)[0] : n);

/** 그 자리 OVR. 넥슨 1강 포지션 OVR + 강화 보정 + (켜져 있으면) 집중훈련. */
export function ovrOf(card: SquadCard | undefined, m: Member, pos: OvrPosition, withTrain: boolean) {
  const a = card?.ability;
  const base = a?.positionOvr[pos];
  if (!a || base === undefined) return null;
  return base + enhanceBonus(m.lv) + (withTrain ? trainDelta(a.stats, pos, m.lv, m.train) : 0);
}

const ACTION = (spid: number) => `https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/playersAction/p${spid}.png`;
/** 시즌별 선수 얼굴. 없으면 기본 얼굴로 바꾼다. */
export function Face({ spid, className = "" }: { spid: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={photoRef(spid)} className={className} src={ACTION(spid)} alt="" loading="lazy" onError={(e) => photoFallback(e.currentTarget, spid)} />
  );
}

/** 특성·훈련코치 아이콘. 번호를 모르면 첫 글자 타일. */
export function TraitIcon({ name, px = 28 }: { name: string; px?: number }) {
  const src = traitIcon(name);
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img className="ticon" src={src} alt="" width={px} height={px} loading="lazy" />
    : <span className="ticon tnone" style={{ width: px, height: px }} aria-hidden="true">{name[0]}</span>;
}

const BASIS = { off: "공식", agg: "집계", un: "비공식", none: "데이터 없음" } as const;
export const Basis = ({ k }: { k: keyof typeof BASIS }) => <span className={`basis ${k}`}>{BASIS[k]}</span>;

/** 강화 배지와 1~13강 고르기 판. */
export function LvBadge({ lv, open, onToggle }: { lv: number; open: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={`lvbadge gb ${gcls(lv)} num`} aria-expanded={open} aria-label={`강화 ${lv}강, 눌러서 바꾸기`} onClick={onToggle}>
      {lv}강 <span aria-hidden="true">▾</span>
    </button>
  );
}
export function LvGrid({ lv, onPick }: { lv: number; onPick: (n: number) => void }) {
  return (
    <div className="lvgrid mt-3" role="group" aria-label="강화 고르기">
      {Array.from({ length: 13 }, (_, i) => i + 1).map((n) => (
        <button type="button" key={n} className={`lvcell gb ${gcls(n)}`} aria-pressed={lv === n} onClick={() => onPick(n)}>{n}</button>
      ))}
    </div>
  );
}

/** 이 브라우저(localStorage)에 남는 상태. 다른 메뉴에 갔다 와도, 창·탭을 닫았다 열어도 그대로. 브라우저에서만 그리는 화면 안에서 쓴다. */
export function useStored<T>(key: string, init: T, ok: (v: unknown) => v is T = (v): v is T => v !== null && typeof v === typeof init): [T, (v: T | ((p: T) => T)) => void] {
  const [v, set] = useState<T>(() => { try { const x: unknown = JSON.parse(localStorage.getItem(key) ?? "null"); return ok(x) ? x : init; } catch { return init; } });
  useEffect(() => { localStorage.setItem(key, JSON.stringify(v)); }, [key, v]);
  return [v, set];
}

/** 탭을 오가도 다시 받지 않게, 페이지가 살아 있는 동안 한 번만 묻는다. */
type Ranker = Awaited<ReturnType<typeof rankerTraits>>;
const rankerCache = new Map<string, Promise<Ranker>>();
export const rankerOf = (pos: string) => { if (!rankerCache.has(pos)) rankerCache.set(pos, rankerTraits(pos).catch(() => ({ total: 0, traits: [] }))); return rankerCache.get(pos)!; };
type Faces = Awaited<ReturnType<typeof cardFaces>>;
const faceCache = new Map<number, Promise<Faces>>();
export const facesOf = (spid: number) => { if (!faceCache.has(spid)) faceCache.set(spid, cardFaces(spid).catch(() => [])); return faceCache.get(spid)!; };
/** 캐시된 값을 받아 두는 상태. key가 바뀌면 새로 받는다. */
export function useCached<K, V>(key: K, get: (k: K) => Promise<V>): V | null {
  const [got, setGot] = useState<{ key: K; v: V } | null>(null);
  useEffect(() => { let on = true; get(key).then((v) => on && setGot({ key, v })); return () => { on = false; }; }, [key, get]);
  return got && got.key === key ? got.v : null;
}
