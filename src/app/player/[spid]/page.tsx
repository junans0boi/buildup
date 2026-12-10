import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ClassBadge } from "@/components/ClassBadge";
import { Term } from "@/components/Term";
import { getPlayer } from "@/lib/player/queries";
import { playerImageUrl } from "@/lib/player/search";
import { rate } from "@/lib/tier/tier";

const fmt = (v: number) => v.toFixed(2);
const pct = (v: number | null) => (v === null ? "–" : `${v}%`);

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
  const { player, cards, ranker } = found;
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
                {player.name} <ClassBadge name={player.className} img={player.classImg} className="text-lime text-[20px]" />
              </h1>
            </div>
          </div>
        </div>
      </section>
      <div className="max-w-page mx-auto px-5 pb-16 -mt-6 relative space-y-6">
        <section className="panel p-5" aria-labelledby="ranker">
          <h2 id="ranker" className="panel-head text-lg">이 카드의 <Term name="랭커" /> 경기 기록</h2>
          {ranker.length === 0 ? (
            <p className="mt-2 text-muted">
              아직 모은 랭커 기록이 없어요. 전적 검색에 나온 카드만 조사해서 빠진 카드가 많아요.{" "}
              <Link href="/tier" className="font-bold text-lime-ink underline underline-offset-4">랭커가 쓴 다른 카드 보기</Link>
            </p>
          ) : (
            <>
              <p className="mt-1 text-[15px] text-muted">
                <Term name="공식경기" /> 상위 랭커가 이 카드를 그 자리에 썼을 때의 한 경기 평균이에요(NEXON Open API, 최근 최대 20경기).
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[34em] text-[15px] text-right">
                  <thead className="text-muted">
                    <tr className="border-b border-line">
                      <th scope="col" className="py-2 text-left font-bold">자리</th>
                      <th scope="col" className="font-bold">경기</th>
                      <th scope="col" className="font-bold">골</th>
                      <th scope="col" className="font-bold">도움</th>
                      <th scope="col" className="font-bold"><Term name="유효슛" /></th>
                      <th scope="col" className="font-bold">패스 성공</th>
                      <th scope="col" className="font-bold">드리블 성공</th>
                      <th scope="col" className="font-bold">태클+차단</th>
                    </tr>
                  </thead>
                  <tbody className="num">
                    {ranker.map((r) => (
                      <tr key={r.positionName} className="border-b border-line">
                        <th scope="row" className="py-2 text-left font-num font-bold">{r.positionName}</th>
                        <td>{r.matchCount}</td>
                        <td>{fmt(r.stats.goal)}</td>
                        <td>{fmt(r.stats.assist)}</td>
                        <td>{fmt(r.stats.effectiveShoot)}</td>
                        <td>{pct(rate(r.stats.passSuccess, r.stats.passTry))}</td>
                        <td>{pct(rate(r.stats.dribbleSuccess, r.stats.dribbleTry))}</td>
                        <td>{fmt(r.stats.tackle + r.stats.block)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
        <section className="panel p-5" aria-labelledby="cards">
          <h2 id="cards" className="panel-head text-lg">같은 선수의 다른 시즌 카드 <span className="num">{cards.length}</span>장</h2>
          <p className="mt-1 text-[15px] text-muted">최근에 나온 시즌부터, 스페셜 → 라이브 → 아이콘 순이에요.</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {cards.map((c) => (
              <li key={c.spid}>
                <Link
                  href={`/player/${c.spid}`}
                  aria-current={c.spid === player.spid ? "page" : undefined}
                  className={`inline-flex items-center min-h-[44px] px-3 border ${c.spid === player.spid ? "border-lime bg-navy text-white" : "border-line hover:bg-bg"}`}
                >
                  <ClassBadge name={c.className} img={c.classImg} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel p-5" aria-labelledby="next">
          <h2 id="next" className="panel-head text-lg">이 카드로 다음에 할 일</h2>
          <ul className="mt-3 grid sm:grid-cols-2 gap-3">
            <li>
              <Link href="/enhance" className="block h-full p-4 border border-line hover:bg-bg">
                <span className="font-bold">육성 계산기</span>
                <span className="block text-[15px] text-muted">몇 강까지 올리면 BP가 얼마나 드는지 계산해요.</span>
              </Link>
            </li>
            <li>
              <Link href="/community" className="block h-full p-4 border border-line hover:bg-bg">
                <span className="font-bold">커뮤니티</span>
                <span className="block text-[15px] text-muted">다른 구단주가 올린 스쿼드와 후기를 봐요.</span>
              </Link>
            </li>
          </ul>
        </section>
        <p className="text-[15px] text-muted">
          <Term name="OVR" />·능력치, <Term name="급여" />, <Term name="특성" />, 시세(<Term name="BP" />)는 넥슨 데이터센터 수집이 들어오면 여기에 채울게요.
        </p>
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
