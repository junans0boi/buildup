import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cachedPrices } from "@/lib/price/actions";
import { squadCards } from "@/lib/squad/queries";
import { parseSquad, readSquadCookie, SQUAD_COOKIE } from "@/lib/squad/squad";
import { SquadMaker } from "./SquadMaker";
import "./squad.css";

export const metadata = { title: "스쿼드메이커 - 빌드업" };

/** 주소(f=포메이션, p=선수.강화)나 마지막 스쿼드 쿠키의 스쿼드를 읽어 카드 능력치·오늘 시세와 함께 넘긴다. 조작은 SquadMaker(브라우저). */
async function Loader({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const params = await searchParams;
  // 주소에 스쿼드가 없으면 SquadMaker는 이 브라우저의 마지막 스쿼드를 되살린다. 쿠키에 같은 것이 있어 이름·카드·오늘 시세를 첫 화면에 같이 내려 준다
  // (브라우저에서 따로 받으면 서버 액션이 한 줄로 서서 시세 요청 뒤에 이름이 온다)
  const last = readSquadCookie((await cookies()).get(SQUAD_COOKIE)?.value);
  const sq = params.p !== undefined || !last ? parseSquad(params) : last.squad;
  const placed = sq.players.flatMap((p) => (p ? [p] : []));
  const [cards, prices] = await Promise.all([
    squadCards([...new Set([...placed.map((p) => p.spid), ...(last?.bench ?? [])])]).catch(() => null),
    cachedPrices(placed.map((p) => [p.spid, p.lv])).catch(() => ({})),
  ]);
  if (!cards) return <p className="max-w-page mx-auto px-5 py-10">선수 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
  return <SquadMaker formation={sq.formation} players={sq.players} cards={Object.fromEntries(cards)} prices={prices} />;
}

export default function SquadPage({ searchParams }: PageProps<"/squad">) {
  return (
    <main>
      <Suspense fallback={<div className="sqm min-h-[70vh]"><p className="max-w-page mx-auto px-5 py-10 text-mute">불러오는 중이에요.</p></div>}>
        <Loader searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
