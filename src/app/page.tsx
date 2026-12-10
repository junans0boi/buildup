import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ClassBadge } from "@/components/ClassBadge";
import { Term } from "@/components/Term";
import { playerImageUrl } from "@/lib/player/search";
import { listRankerStats } from "@/lib/tier/queries";
import { GROUPS, rankRows, SCORE, type GroupKey } from "@/lib/tier/tier";
import { NickSearch } from "./NickSearch";

const SHORTCUTS = [
  { href: "/player", title: "선수 찾기", desc: "이름이나 시즌으로 카드를 찾아요" },
  { href: "/record", title: "전적 보기", desc: "최근 경기와 슛 위치를 봐요" },
  { href: "/analysis", title: "플레이 분석", desc: "내 약점과 고치는 법을 알려 줘요" },
  { href: "/tier", title: "랭커 선수 티어", desc: "랭커가 쓴 카드의 경기 기록" },
  { href: "/enhance", title: "육성 계산기", desc: "강화 확률과 드는 BP를 계산해요" },
  { href: "/shop", title: "현질 계산", desc: "상품마다 기댓값을 비교해요" },
  { href: "/fun", title: "재미", desc: "상점 연습실과 미니게임" },
  { href: "/community", title: "커뮤니티", desc: "스쿼드를 공유하고 물어봐요" },
];

const TOP_GROUPS: GroupKey[] = ["fw", "mf", "df"]; // 골키퍼는 점수 기준이 없어 뺀다(tier.ts SCORE.gk)
const kst = (d: Date) => d.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

async function TierTops() {
  await connection(); // 요청 때마다 DB를 읽는다
  let data;
  try {
    data = await Promise.all(TOP_GROUPS.map(async (g) => ({ g, d: await listRankerStats(g) })));
  } catch {
    return <p className="mt-3 text-muted">랭커 기록을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
  }
  const tops = data.map(({ g, d }) => ({ g, top: rankRows(d.rows, g)[0] })).filter((x) => x.top);
  const at = data[0]?.d.collectedAt;
  if (!tops.length) return <p className="mt-3 text-muted">아직 모은 랭커 기록이 없어요.</p>;
  return (
    <>
      <ol className="mt-3 divide-y divide-line">
        {tops.map(({ g, top }) => (
          <li key={g}>
            <Link href={`/player/${top.spid}`} className="grid grid-cols-[48px_1fr_auto] items-center gap-3 py-3 hover:bg-bg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="w-12 h-12 bg-bg object-cover object-top" src={playerImageUrl(top.spid)} alt="" loading="lazy" />
              <span className="min-w-0">
                <span className="font-bold">{top.name}</span>{" "}
                <ClassBadge name={top.className} img={null} className="text-[15px] text-lime-ink" />
                <span className="block text-[15px] text-muted"><span className={`pos ${g}`}>{top.positionName}</span> {GROUPS[g].label} 1위</span>
              </span>
              <span className="text-right text-[15px] text-muted">
                {SCORE[g]!.label}
                <span className="block num text-xl font-bold text-ink">{top.score?.toFixed(2)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[15px] text-muted">
        한 경기 평균, 빌드업 비공식 기준이에요.{at && <> 갱신 <span className="num">{kst(new Date(at))}</span></>}
      </p>
    </>
  );
}

export default function Home() {
  return (
    <main>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-12 pb-20 grid lg:grid-cols-[1.1fr_1fr] gap-10 items-center">
          <div>
            <p className="font-bold text-lime">FC온라인을 막 시작한 구단주를 위한 도우미</p>
            <h1 className="mt-3 text-[32px] sm:text-[44px] leading-[1.2] font-black tracking-tight">내 경기부터 보고,<br />키우는 법까지 한 번에.</h1>
            <p className="mt-4 text-white/75 max-w-[34em]">
              <Term name="OVR" />, <Term name="강화" />, <Term name="팀컬러" />처럼 밑줄 친 말은 눌러 보면 뜻이 나와요.
            </p>
            <div className="mt-7"><NickSearch /></div>
            <p className="mt-4 text-[15px] text-white/70">
              선수를 찾고 있나요? <Link href="/player" className="underline underline-offset-4 hover:text-white">선수 이름으로 찾기</Link>
            </p>
          </div>
          <section className="bg-white text-ink p-5" aria-labelledby="tops">
            <div className="flex items-end justify-between gap-3">
              <h2 id="tops" className="panel-head text-lg">랭커 티어 포지션별 1위</h2>
              <Link href="/tier" className="text-[15px] font-bold text-lime-ink underline underline-offset-4">전체 보기</Link>
            </div>
            <Suspense fallback={<p className="mt-3 text-muted">불러오는 중…</p>}>
              <TierTops />
            </Suspense>
          </section>
        </div>
      </section>

      <nav className="max-w-page mx-auto px-5 -mt-8 relative pb-16" aria-labelledby="shortcuts">
        <h2 id="shortcuts" className="sr-only">바로가기</h2>
        <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {SHORTCUTS.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="panel block h-full p-4 sm:p-5 hover:border-muted">
                <span className="font-bold text-lg">{s.title}</span>
                <span className="mt-1 block text-[15px] text-muted">{s.desc}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
