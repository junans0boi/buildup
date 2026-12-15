"use client";

import { useRouter } from "next/navigation";
import { ColorSelect } from "../compare/Compare";
import { Term } from "@/components/Term";
import { detailHref, MAX_ADAPT, type SlotColors } from "@/lib/player/compare";
import type { ColorRow } from "@/lib/teamcolor/real";

/** 적응도와 소속·특성·강화 팀컬러 고르기. 바꾸면 주소만 바꿔 서버가 다시 그린다. */
export function AbilityControls({ spid, lv, adapt, tc, own, enhance }: { spid: number; lv: number; adapt: number; tc: SlotColors; own: ColorRow[]; enhance: ColorRow[] }) {
  const router = useRouter();
  const go = (a: number, t: SlotColors) => router.replace(detailHref(spid, lv, a, t), { scroll: false });
  return (
    <div className="mt-3 grid sm:grid-cols-2 gap-x-4 gap-y-2 max-w-xl text-[15px]">
      <label>적응도
        <select className="min-h-[36px] w-full rounded-md bg-stand2 border border-[#33445C] px-1.5 text-[15px]" value={adapt} onChange={(e) => go(Number(e.target.value), tc)}>
          {Array.from({ length: MAX_ADAPT }, (_, i) => <option key={i} value={i + 1}>{i + 1}단계 (+{i})</option>)}
        </select>
      </label>
      <ColorSelect label={<>소속 <Term name="팀컬러" /></>} value={tc.aff} rows={own.filter((r) => r.category === "affiliation")} onChange={(v) => go(adapt, { ...tc, aff: v })} />
      <ColorSelect label="특성 팀컬러" value={tc.feat} rows={own.filter((r) => r.category === "feature")} onChange={(v) => go(adapt, { ...tc, feat: v })} />
      <ColorSelect label="강화 팀컬러" value={tc.enh} rows={enhance} onChange={(v) => go(adapt, { ...tc, enh: v })} note={(c) => (c.minGrade! > lv ? ` · ${c.minGrade}강부터` : "")} />
    </div>
  );
}
