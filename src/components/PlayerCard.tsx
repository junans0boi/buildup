"use client";

import Link from "next/link";
import { classAbbr } from "../lib/player/season";
import { playerImageUrl } from "../lib/player/search";
import { gbClass, posKind } from "../lib/player/ability";

const ACTION = (spid: number) => `https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/playersAction/p${spid}.png`;
/** 강화 금속색: 2~4 동, 5~7 은, 8+ 금, 1강은 기본(회색). */
/** 시즌 사진 실패 → 기본 얼굴 → 그것도 실패면 숨김. 하이드레이션 전에 이미 실패한 이미지는 ref에서 잡는다. */
export function photoFallback(el: HTMLImageElement, spid: number) {
  if (el.dataset.f) el.style.visibility = "hidden";
  else { el.dataset.f = "1"; el.src = playerImageUrl(spid); }
}
export const photoRef = (spid: number) => (el: HTMLImageElement | null) => {
  if (el && el.complete && el.naturalWidth === 0 && !el.dataset.f) photoFallback(el, spid);
};
/** 서버 화면에서도 쓰는 시즌 사진(없으면 기본 얼굴). */
export function SeasonPhoto({ spid, className }: { spid: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={photoRef(spid)} className={className} src={ACTION(spid)} alt="" loading="lazy" onError={(e) => photoFallback(e.currentTarget, spid)} />;
}

export const metalOf = (lv: number) => (lv >= 11 ? "plat" : lv >= 8 ? "gold" : lv >= 5 ? "silver" : lv >= 2 ? "bronze" : "");

export interface PlayerCardProps {
  spid: number;
  name: string;
  /** 표시할 포지션(ST, CAM…). 색은 포지션으로 정한다. */
  pos: string;
  /** 보여 줄 OVR. 강화 보정은 부르는 쪽에서 이미 더한 값. */
  ovr: number;
  /** 강화 단계 1~13. 띠 글자와 테두리 금속색. */
  lv?: number;
  pay?: number | null;
  /** 시즌 배지(ClassBadge와 같은 meta_class 이름·이미지). */
  season?: { name: string | null; img: string | null };
  /** xs 50×70(표 안, 이름·급여 숨김) · sm 80×112 · md 110×154 · lg 150×210. 다른 크기는 className="[--fs:13px]". */
  size?: "xs" | "sm" | "md" | "lg";
  op?: boolean;
  selected?: boolean;
  /** 있으면 링크 카드(마우스 올리면 살짝 뜸). */
  href?: string;
  /** 버튼 안에 넣을 때: 카드는 스크린리더에서 숨기고 버튼이 이름을 갖는다. */
  decorative?: boolean;
  className?: string;
}

/**
 * 공통 선수 카드(mockups/redesign/final.html .pc). 사진이 카드 위로 1.2em(약 12%) 튀어나오니 부모에 위 여백을 둔다.
 * 시즌 사진(playersAction) → 없으면 기본 얼굴 → 그것도 없으면 숨김.
 */
export function PlayerCard({ spid, name, pos, ovr, lv = 1, pay, season, size = "md", op, selected, href, decorative, className = "" }: PlayerCardProps) {
  const ssn = season ? classAbbr(season.name) : "";
  const label = `${name}${ssn ? ` ${ssn}` : ""} ${pos} OVR ${ovr} ${lv}강${pay != null ? ` 급여 ${pay}` : ""}`;
  const cls = `pc ${size} ${metalOf(lv)} ${selected ? "sel" : ""} ${className}`;
  const body = (
    <>
      <span className="pc-frame" />
      <span className="pc-in" />
      <span className="pc-ph">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={photoRef(spid)} src={ACTION(spid)} alt="" loading="lazy" onError={(e) => photoFallback(e.currentTarget, spid)} />
      </span>
      <span className="pc-meta">
        <span className="pc-ovr">{ovr}</span>
        <span className={`pc-pos ${posKind(pos)}`}>{pos}</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {season?.img && <img className="pc-ssn" src={season.img} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
      </span>
      <span className="pc-name">{name}</span>
      <span className="pc-band">
        <span className={`pc-lv gb ${gbClass(lv)}`}>+{lv}</span>
        {pay != null && <small>급여 {pay}</small>}
      </span>
      {op && <span className="op">OP</span>}
    </>
  );
  if (href) return <Link href={href} className={cls} aria-label={label}>{body}</Link>;
  if (decorative) return <span className={cls} aria-hidden="true">{body}</span>;
  return <div className={cls} role="img" aria-label={label}>{body}</div>;
}
