import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Term } from "@/components/Term";
import { getPlayer } from "@/lib/player/queries";
import { playerImageUrl, shortClassName } from "@/lib/player/search";

async function Detail({ params }: { params: PageProps<"/player/[spid]">["params"] }) {
  await connection();
  const { spid: raw } = await params;
  const spid = Number(raw);
  if (!Number.isInteger(spid) || spid <= 0) notFound();
  let found;
  try {
    found = await getPlayer(spid);
  } catch {
    return <p className="max-w-page mx-auto px-5 py-12">선수 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
  }
  if (!found) notFound();
  const { player, cards } = found;
  const cls = shortClassName(player.className);
  const pending = (
    <p className="mt-2 text-[15px] text-muted">수집 예정(1단계 후반). 지금은 이름과 시즌만 알 수 있어요.</p>
  );
  return (
    <>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-8 pb-14">
          <Link href="/player" className="text-white/75 underline underline-offset-4">&larr; 선수 찾기</Link>
          <div className="mt-5 flex gap-6 items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="w-32 h-32 bg-navy-2 object-cover object-top shrink-0" src={playerImageUrl(player.spid)} alt="" />
            <div>
              <h1 className="text-[30px] sm:text-[38px] font-black tracking-tight">
                {player.name} <span className="font-num text-lime text-[20px] align-middle">{cls}</span>
              </h1>
              <p className="text-white/75">선수 번호 <span className="num">{player.pid}</span> · 카드 번호 <span className="num">{player.spid}</span></p>
            </div>
          </div>
        </div>
      </section>
      <div className="max-w-page mx-auto px-5 pb-16 -mt-6 relative space-y-6">
        <section className="panel p-5" aria-labelledby="cards">
          <h2 id="cards" className="panel-head text-lg">같은 선수의 다른 시즌 카드 <span className="num">{cards.length}</span>장</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {cards.map((c) => (
              <li key={c.spid}>
                <Link
                  href={`/player/${c.spid}`}
                  aria-current={c.spid === player.spid ? "page" : undefined}
                  className={`inline-flex items-center min-h-[44px] px-4 border font-num font-bold ${c.spid === player.spid ? "border-lime bg-navy text-white" : "border-line hover:bg-bg"}`}
                >
                  {shortClassName(c.className)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <div className="grid md:grid-cols-2 gap-6">
          <section className="panel p-5">
            <h2 className="panel-head text-lg"><Term name="OVR" />와 세부 능력치</h2>
            {pending}
          </section>
          <section className="panel p-5">
            <h2 className="panel-head text-lg"><Term name="급여" /></h2>
            {pending}
          </section>
          <section className="panel p-5">
            <h2 className="panel-head text-lg"><Term name="특성" /></h2>
            {pending}
          </section>
          <section className="panel p-5">
            <h2 className="panel-head text-lg">시세 (<Term name="BP" />)</h2>
            {pending}
          </section>
        </div>
      </div>
    </>
  );
}

export default function PlayerDetailPage(props: PageProps<"/player/[spid]">) {
  return (
    <main>
      <Suspense fallback={<p className="max-w-page mx-auto px-5 py-12">불러오는 중…</p>}>
        <Detail params={props.params} />
      </Suspense>
    </main>
  );
}
