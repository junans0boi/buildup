import { Suspense } from "react";
import { connection } from "next/server";
import { squadCards } from "@/lib/squad/queries";
import { parseSquad } from "@/lib/squad/squad";
import { SquadMaker } from "./SquadMaker";
import "./squad.css";

export const metadata = { title: "스쿼드메이커 - 빌드업" };

/** 주소(f=포메이션, p=선수.강화)에 있는 스쿼드를 읽어 카드 능력치와 함께 넘긴다. 조작은 SquadMaker(브라우저). */
async function Loader({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const sq = parseSquad(await searchParams);
  const cards = await squadCards(sq.players.flatMap((p) => (p ? [p.spid] : []))).catch(() => null);
  if (!cards) return <p className="max-w-page mx-auto px-5 py-10">선수 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
  return <SquadMaker formation={sq.formation} players={sq.players} cards={Object.fromEntries(cards)} />;
}

export default function SquadPage({ searchParams }: PageProps<"/squad">) {
  return (
    <main>
      <Suspense fallback={<div className="sqm tool min-h-[70vh]"><p className="max-w-page mx-auto px-5 py-10 text-white/70">불러오는 중이에요.</p></div>}>
        <Loader searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
