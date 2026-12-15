import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { parseCompare } from "@/lib/player/compare";
import { getCompareCards } from "@/lib/player/queries";
import { colorIdsOf } from "@/lib/teamcolor/active";
import { colorRows } from "@/lib/teamcolor/queries";
import { Compare } from "./Compare";

export const metadata = { title: "선수 비교 - 빌드업" };

async function Body({ searchParams }: { searchParams: PageProps<"/player/compare">["searchParams"] }) {
  await connection();
  const slots = parseCompare(await searchParams);
  let cards: Awaited<ReturnType<typeof getCompareCards>> = [];
  let rows: Awaited<ReturnType<typeof colorRows>> = new Map();
  if (slots.length > 0) {
    try {
      cards = await getCompareCards(slots.map((x) => x.spid));
      rows = await colorRows(colorIdsOf(cards));
    } catch {
      return <p className="box p-5">선수 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
    }
  }
  // URL 순서·값은 지키고, DB에 없는 카드만 뺀다
  const found = slots.filter((x) => cards.some((c) => c.player.spid === x.spid));
  return <Compare key={found.map((x) => x.spid).join(",")} initial={found} cards={cards} colors={[...rows.values()]} missing={slots.length - found.length} />;
}

export default function ComparePage(props: PageProps<"/player/compare">) {
  return (
    <main className="max-w-page mx-auto px-5 pt-6 pb-16">
      <Link href="/player" className="inline-flex items-center min-h-[44px] mb-2 mute underline underline-offset-4 hover:text-chalk">&larr; 선수 찾기</Link>
      <h1 className="text-[28px] font-extrabold tracking-tight">선수 비교</h1>
      <p className="mute mt-1 mb-5">카드 2~3장의 세부 능력치를 강화·적응도·팀컬러(전체·세부 보너스)를 넣은 실제 값으로 나란히 봐요. 화살표 숫자는 첫 카드와의 차이예요.</p>
      <Suspense fallback={<p className="mute">불러오는 중…</p>}>
        <Body searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
