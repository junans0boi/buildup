import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ClassBadge } from "@/components/ClassBadge";
import { Term } from "@/components/Term";
import { playerImageUrl } from "@/lib/player/search";
import { listRankerStats } from "@/lib/tier/queries";
import { FULL_SAMPLE, GROUPS, isGroupKey, rankRows, rate, SCORE, teamColorId, TIER_TOP, type GroupKey } from "@/lib/tier/tier";

export const metadata = { title: "랭커 선수 티어 - 빌드업" };

const fmt = (v: number) => v.toFixed(2);
/** 한 화면에 보여 줄 줄 수. */
const LIMIT = 30;

async function TierTable({ searchParams }: { searchParams: PageProps<"/tier">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const group: GroupKey = isGroupKey(sp.pos) ? sp.pos : "fw";
  const tc = teamColorId(sp.tc);
  // 팀컬러 보기: ?view=team(아직 안 고름) 또는 ?tc=id(고름)
  const teamView = tc !== null || sp.view === "team";
  let data;
  try {
    data = await listRankerStats(group, tc);
  } catch {
    return <p className="panel p-5">랭커 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
  }
  const score = SCORE[group];
  const rows = rankRows(data.rows, group).slice(0, LIMIT);
  const top = rows[0];
  const color = data.teamColors.find((c) => c.id === tc) ?? null;
  const href = (g: GroupKey) => (tc !== null ? `/tier?tc=${tc}&pos=${g}` : teamView ? `/tier?view=team&pos=${g}` : `/tier?pos=${g}`);
  const belong = data.teamColors.filter((c) => c.kind === "belong");
  const relation = data.teamColors.filter((c) => c.kind === "relation");
  return (
    <>
      <section className="tipbox">
        <p className="max-w-[48em]">
          <b>빌드업이 정한 비공식 티어</b>예요. 전적 검색에 나온 선수 <span className="num">{data.total.toLocaleString()}</span>명(자리 포함)만 조사해서, 여기 없는 선수도 랭커가 쓸 수 있어요.
        </p>
        <details className="mt-1 max-w-[48em]">
          <summary className="cursor-pointer font-semibold min-h-11 flex items-center">티어를 매기는 법</summary>
          <p>
            넥슨이 매긴 등급이 아니에요. 랭커가 그 선수를 쓴 최근 {FULL_SAMPLE}경기의 한 경기 평균 기록으로 줄을 세워,{" "}
            <b>위에서 {TIER_TOP.S * 100}%</b> 안이면 S, <b>{TIER_TOP.A * 100}%</b> 안이면 A, 그 아래는 B예요. 얼마나 많은 랭커가 쓰는지는 반영하지 못했어요.
          </p>
        </details>
      </section>

      <section className="panel p-4 sm:p-6" aria-labelledby="t-h">
        <h2 id="t-h" className="panel-head text-xl">{color ? `${color.name} 팀컬러 티어표` : teamView ? "팀컬러별 티어표" : "포지션별 티어표"}</h2>
        <nav aria-label="보기" className="tier-filter mt-4 flex flex-wrap gap-2 text-[15px] font-bold">
          <Link href={`/tier?pos=${group}`} aria-current={!teamView ? "page" : undefined}>포지션별 전체</Link>
          <Link href={`/tier?view=team&pos=${group}`} aria-current={teamView ? "page" : undefined}>팀컬러 → 포지션</Link>
        </nav>
        {teamView && (
          data.teamColors.length === 0 ? (
            <p className="mt-4 max-w-[48em] text-muted">
              선수별 팀컬러를 아직 모으는 중이에요. 다 모이면 여기서 팀컬러를 골라 그 팀컬러 선수만 줄 세워 볼 수 있어요.
              그동안은 <Link href={`/tier?pos=${group}`} className="underline underline-offset-4">포지션별 전체</Link>를 봐 주세요.
            </p>
          ) : (
            <form action="/tier" className="mt-4 flex flex-wrap gap-2 max-w-full">
              <input type="hidden" name="pos" value={group} />
              <label className="sr-only" htmlFor="tc">팀컬러</label>
              <select id="tc" name="tc" defaultValue={tc ?? ""} required className="h-12 px-3 border border-line bg-white text-ink min-w-0 max-w-full flex-1 sm:flex-none">
                <option value="" disabled>팀컬러 고르기</option>
                {([["소속 팀컬러(클럽·국가)", belong], ["관계 팀컬러", relation]] as const).map(([label, list]) => list.length > 0 && (
                  <optgroup key={label} label={label}>
                    {list.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.cards}장)</option>)}
                  </optgroup>
                ))}
              </select>
              <button className="h-12 px-6 bg-navy text-white font-bold">보기</button>
            </form>
          )
        )}
        <nav aria-label="포지션" className="tier-filter mt-3 flex flex-wrap gap-2 text-[15px] font-bold">
          {(Object.keys(GROUPS) as GroupKey[]).map((k) => (
            <Link key={k} href={href(k)} aria-current={k === group ? "page" : undefined}>{GROUPS[k].label}</Link>
          ))}
        </nav>
        {teamView && !color ? (
          data.teamColors.length > 0 && <p className="mt-4 text-muted">{tc !== null ? "이 팀컬러를 가진 랭커 카드가 없어요. 다른 팀컬러를 골라 주세요." : "팀컬러를 고르면 그 팀컬러 선수만 이 자리에서 줄 세워 보여 드려요."}</p>
        ) : top ? (
          <>
            <p className="mt-4 text-lg font-bold">
              {score && top.score !== null
                ? <>{color ? `${color.name} ` : ""}{GROUPS[group].label} 1위는 {top.name}({top.positionName}). 랭커가 쓰면 한 경기에 {score.label} <span className="num">{fmt(top.score)}</span>개를 올렸어요.</>
                : <>골키퍼는 선방 기록이 Open API에 없어서 티어를 매기지 않았어요. 랭커가 쓴 기록이 있는 골키퍼만 보여 드려요.</>}
            </p>
            <ol className="mt-3 divide-y divide-line border-y border-line">
              {rows.map((p) => {
                const pass = rate(p.stats.passSuccess, p.stats.passTry);
                const cells = [
                  ...(score && p.score !== null ? [[score.label, fmt(p.score)]] : []),
                  ["골", fmt(p.stats.goal)],
                  ["도움", fmt(p.stats.assist)],
                  ["패스 성공", pass === null ? "–" : `${pass}%`],
                ];
                return (
                  <li key={`${p.spid}-${p.positionName}`} className={`py-4 grid grid-cols-[44px_1fr] sm:grid-cols-[44px_minmax(0,1.1fr)_minmax(0,1.4fr)] gap-x-4 gap-y-2 items-center ${p.few ? "opacity-70" : ""}`}>
                    {p.tier
                      ? <span className={`tier-chip ${p.tier}`} aria-label={`${p.tier} 티어`}>{p.tier}</span>
                      : <span className="tier-chip B" aria-label="티어 없음">–</span>}
                    <div className="min-w-0">
                      <Link href={`/player/${p.spid}`} className="flex items-center gap-3 min-w-0 hover:underline underline-offset-4">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className="w-12 h-12 rounded-full bg-bg border-2 border-line object-cover object-top shrink-0" src={playerImageUrl(p.spid)} alt="" loading="lazy" />
                        <span className="min-w-0">
                          <span className="font-bold">{p.name}</span>{" "}
                          <ClassBadge name={p.className} img={p.classImg} className="text-[15px] text-lime-ink" />{" "}
                          <span className={`pos ${group}`}>{p.positionName}</span>
                          <span className="block text-[15px] text-muted">
                            랭커 <span className="num">{p.matchCount}</span>경기 평균{p.few ? ", 표본이 적어 티어를 매기지 않았어요" : ""}
                          </span>
                        </span>
                      </Link>
                      {!color && p.teamColors && (
                        <p className="mt-1 pl-[60px] flex flex-wrap gap-x-3 gap-y-1 text-[14px]">
                          <span className="sr-only">소속 팀컬러:</span>
                          {p.teamColors.filter((c) => c.kind === "belong").map((c) => (
                            <Link key={c.id} href={`/tier?tc=${c.id}&pos=${group}`} className="text-muted underline underline-offset-4 hover:text-ink">{c.name}</Link>
                          ))}
                        </p>
                      )}
                    </div>
                    <dl className="max-sm:col-span-2 grid grid-cols-[repeat(4,minmax(0,1fr))] gap-x-3 text-[15px]">
                      {cells.map(([k, v]) => (
                        <div key={k}>
                          <dt className="text-muted">{k}</dt>
                          <dd className="num font-bold">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                );
              })}
            </ol>
            <p className="mt-3 text-[15px] text-muted">
              숫자는 모두 한 경기 평균이에요. 위에서 <span className="num">{LIMIT}</span>명까지 보여 드려요.
            </p>
            <p className="mt-1 text-[15px] text-muted">
              출처는 NEXON Open API의 <Term name="공식경기" /> 상위 1만 명 <Term name="랭커" /> 통계예요.
              {data.createDate && <> 넥슨 집계 시각 <span className="num">{data.createDate.slice(0, 16).replace("T", " ")}</span>.</>}
            </p>
          </>
        ) : (
          <p className="mt-4 text-muted">{color ? `${color.name} 팀컬러 ${GROUPS[group].label} 중 랭커가 쓴 카드가 없어요.` : "아직 모은 랭커 기록이 없어요."}</p>
        )}
      </section>

      <section className="panel p-6">
        <h2 className="panel-head text-xl">아직 준비 중인 것</h2>
        <p className="mt-2 max-w-[48em]">
          &quot;랭커 100명 중 몇 명이 쓰는지&quot;, <Term name="강화" /> 단계 분포, <Term name="포메이션" /> 사용률, 두 선수 능력치 비교는 아직 보여 드리지 못해요.
          NEXON Open API에는 이 값이 없어서, 근거 없는 숫자를 넣지 않았어요.
        </p>
      </section>
    </>
  );
}

export default function TierPage(props: PageProps<"/tier">) {
  return (
    <main>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-6 pb-10 sm:pt-10 sm:pb-16">
          <h1 className="text-[30px] sm:text-[38px] leading-tight font-black tracking-tight">랭커 선수 티어</h1>
          <p className="mt-2 text-white/75 max-w-[40em] max-sm:hidden">랭커가 자리마다 쓴 선수가 경기에서 어땠는지 보여 드려요.</p>
        </div>
      </section>
      <div className="max-w-page mx-auto px-5 pt-5 sm:pt-8 pb-16 space-y-6 sm:space-y-10">
        <Suspense fallback={<p>불러오는 중…</p>}>
          <TierTable searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
