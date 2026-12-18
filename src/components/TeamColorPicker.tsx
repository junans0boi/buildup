"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { Active, Judged } from "@/lib/teamcolor/active";

const levelText = (a: Active) => `${a.effect.level}단계(${a.count}명${a.next ? `, ${a.next}명이면 다음 단계` : ""})`;

/**
 * 적용 팀컬러 고르기(PLAN 17단계 3-(c)). 소속은 기본(가장 높은 단계)에서 바꿀 수 있고, 특성(관계)은 켜고 끈다.
 * 고른 값은 주소(?tc=소속, ?tf=특성, 0은 끔)와 이 브라우저(localStorage storageKey)에 남는다. 주소에 없으면 기억한 값으로 다시 연다.
 */
export function TeamColorPicker({ storageKey, judged, chosen, inUrl }: {
  storageKey: string;
  judged: Judged;
  chosen: { affiliation: number | null; feature: number | null };
  /** 주소에 tc·tf가 이미 있나 */
  inUrl: boolean;
}) {
  const router = useRouter();
  const go = (p: { tc: number; tf: number }, save: boolean) => {
    const u = new URL(location.href);
    u.searchParams.set("tc", String(p.tc));
    u.searchParams.set("tf", String(p.tf));
    if (save) localStorage.setItem(storageKey, JSON.stringify(p));
    router.replace(u.pathname + u.search, { scroll: false });
  };
  useEffect(() => {
    if (inUrl) return;
    try {
      const p = JSON.parse(localStorage.getItem(storageKey) ?? "null") as { tc?: unknown; tf?: unknown } | null;
      if (p && Number.isInteger(p.tc) && Number.isInteger(p.tf) && (p.tc !== (chosen.affiliation ?? 0) || p.tf !== (chosen.feature ?? 0))) go({ tc: p.tc as number, tf: p.tf as number }, false);
    } catch {
      // 기억한 값이 깨졌으면 기본값 그대로
    }
    // 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tc = chosen.affiliation ?? 0;
  const tf = chosen.feature ?? 0;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <label className="flex min-w-0 max-w-full items-center gap-2">
        <span className="font-bold shrink-0 whitespace-nowrap">소속 팀컬러</span>
        <select className="min-h-11 min-w-0" value={tc} onChange={(e) => go({ tc: Number(e.target.value), tf }, true)}>
          {judged.affiliation.map((a) => <option key={a.id} value={a.id}>{a.name} {levelText(a)}</option>)}
          <option value={0}>{judged.affiliation.length ? "끄기" : "켜지는 소속 팀컬러 없음"}</option>
        </select>
      </label>
      {judged.feature.length > 0 && (
        <label className="flex min-w-0 max-w-full items-center gap-2">
          <span className="font-bold shrink-0 whitespace-nowrap">특성 팀컬러</span>
          <select className="min-h-11 min-w-0" value={tf} onChange={(e) => go({ tc, tf: Number(e.target.value) }, true)}>
            <option value={0}>끄기</option>
            {judged.feature.map((a) => <option key={a.id} value={a.id}>{a.name} {levelText(a)}</option>)}
          </select>
        </label>
      )}
      <span className="text-mute">강화 팀컬러: {judged.enhance ? `${judged.enhance.name} ${levelText(judged.enhance)}` : "없음"}</span>
      {judged.unknown > 0 && <span className="text-mute">팀컬러를 아직 모르는 선발 {judged.unknown}명은 세지 않았어요.</span>}
    </div>
  );
}

