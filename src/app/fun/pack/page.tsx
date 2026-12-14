import type { Metadata } from "next";
import Link from "next/link";
import { PackLoader } from "./PackLoader";

export const metadata: Metadata = { title: "팩까기 가림판 - 빌드업" };

export default function PackPage() {
  return (
    <main className="max-w-[1600px] mx-auto px-3 sm:px-5 pt-7 pb-14">
      <p className="text-[15px] text-mute"><Link href="/fun" className="hover:text-chalk">재미</Link> ›</p>
      <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">팩까기 가림판</h1>
      <p className="mt-1.5 mb-5 text-mute max-w-[44em]">
        방송에서 팩을 열 때 결과 화면을 덮어 두고, 복권 긁듯 칸마다 하나씩 공개하는 도구예요.
      </p>
      <PackLoader />
    </main>
  );
}
