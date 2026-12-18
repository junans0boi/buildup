"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ColorSelect } from "../compare/Compare";
import { Term } from "@/components/Term";
import { MAX_LV } from "@/lib/player/ability";
import { detailHref, MAX_ADAPT, type SlotColors } from "@/lib/player/compare";
import type { ColorRow } from "@/lib/teamcolor/real";

const SEL = "min-h-[40px] w-full rounded-md bg-stand2 border border-[#33445C] px-1.5 text-[15px]";

/** 강화·적응도와 소속·특성·강화 팀컬러 고르기. 바꾸면 주소만 바꿔 서버가 다시 그린다. */
export function AbilityControls({ spid, lv, adapt, tc, own, enhance, tab }: { spid: number; lv: number; adapt: number; tc: SlotColors; own: ColorRow[]; enhance: ColorRow[]; tab: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (l: number, a: number, t: SlotColors) => start(() => router.replace(detailHref(spid, l, a, t, tab), { scroll: false }));
  return (
    <div aria-busy={pending} className="relative rounded-md grid grid-cols-2 lg:grid-cols-5 gap-x-3 gap-y-2 text-[14px] text-mute">
      {pending && <span className="link-pending" role="status">조회 중</span>}
      <label><Term name="강화" /> 단계
        <select className={`${SEL} text-chalk`} value={lv} onChange={(e) => go(Number(e.target.value), adapt, tc)}>
          {Array.from({ length: MAX_LV }, (_, i) => <option key={i} value={i + 1}>{i + 1}강</option>)}
        </select>
      </label>
      <label><Term name="적응도" />
        <select className={`${SEL} text-chalk`} value={adapt} onChange={(e) => go(lv, Number(e.target.value), tc)}>
          {Array.from({ length: MAX_ADAPT }, (_, i) => <option key={i} value={i + 1}>{i + 1}단계 (+{i})</option>)}
        </select>
      </label>
      <ColorSelect label={<>소속 <Term name="팀컬러" /></>} value={tc.aff} rows={own.filter((r) => r.category === "affiliation")} onChange={(v) => go(lv, adapt, { ...tc, aff: v })} />
      <ColorSelect label="특성 팀컬러" value={tc.feat} rows={own.filter((r) => r.category === "feature")} onChange={(v) => go(lv, adapt, { ...tc, feat: v })} />
      <ColorSelect label="강화 팀컬러" value={tc.enh} rows={enhance} onChange={(v) => go(lv, adapt, { ...tc, enh: v })} note={(c) => (c.minGrade! > lv ? ` · ${c.minGrade}강부터` : "")} />
    </div>
  );
}
