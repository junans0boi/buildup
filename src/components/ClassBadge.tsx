import { classAbbr } from "@/lib/player/season";

/** 시즌 배지 이미지(meta_class.img, 30×24) + 시즌 약어. 이미지가 없으면 약어만. 풀 이름은 title. */
export function ClassBadge({ name, img, className = "" }: { name: string | null; img: string | null; className?: string }) {
  return (
    <span title={name ?? undefined} className={`inline-flex items-center gap-1 align-middle font-num font-bold ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {img && <img src={img} alt="" width={30} height={24} className="w-[30px] h-6 shrink-0" loading="lazy" />}
      {classAbbr(name)}
    </span>
  );
}
