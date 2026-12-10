import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ClassBadge } from "@/components/ClassBadge";
import { POSITIONS, posKind } from "@/lib/player/ability";
import { abilityFilterMeta, listClasses, listRankerCards, searchPlayers } from "@/lib/player/queries";
import { hasAbilityFilter, pageHref, PAGE_SIZE, parseSearchParams, playerImageUrl, shortClassName } from "@/lib/player/search";
import { groupClasses } from "@/lib/player/season";

const field = "mt-1 w-full h-11 px-3 bg-white text-ink";
const row = "grid grid-cols-[48px_1fr_auto] items-center gap-3 px-5 py-3 hover:bg-bg";

export const metadata = { title: "선수 찾기 - 빌드업" };

async function Results({ searchParams }: { searchParams: PageProps<"/player">["searchParams"] }) {
  await connection();
  const params = parseSearchParams(await searchParams);
  const filtering = hasAbilityFilter(params);
  const browsing = !params.q && params.classId === null && !filtering;
  let data;
  let classes;
  let ranker;
  let meta;
  try {
    [data, classes, ranker, meta] = await Promise.all([searchPlayers(params), listClasses(), browsing ? listRankerCards() : [], abilityFilterMeta()]);
  } catch {
    return <p className="mt-6 panel p-5">선수 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
  }
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const groups = groupClasses(classes);
  const recent = groups.find((g) => g.kind === "special")?.items.slice(0, 8) ?? [];
  return (
    <>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-10 pb-16">
          <h1 className="text-[30px] sm:text-[38px] font-black tracking-tight">선수 찾기</h1>
          <p className="mt-1 text-white/75">이름을 넣으면 그 선수의 카드를 모두 보여 드려요.</p>
          <form action="/player" role="search" className="mt-5 flex flex-wrap gap-2 max-w-3xl">
            <label className="sr-only" htmlFor="q">선수 이름</label>
            <input id="q" name="q" defaultValue={params.q} placeholder="예: 케인" className="flex-1 min-w-[12em] h-14 px-5 bg-white text-ink text-lg" />
            <label className="sr-only" htmlFor="class">시즌</label>
            <select id="class" name="class" defaultValue={params.classId ?? ""} className="h-14 px-3 bg-white text-ink max-w-full">
              <option value="">모든 시즌</option>
              {groups.map((g) => (
                <optgroup key={g.kind} label={`${g.label} (최신순)`}>
                  {g.items.map((c) => <option key={c.id} value={c.id}>{shortClassName(c.name)}</option>)}
                </optgroup>
              ))}
            </select>
            <button className="h-14 px-7 bg-sky text-navy font-black text-lg">검색</button>
            <details open={filtering} className="basis-full mt-1">
              <summary className="min-h-[44px] inline-flex items-center cursor-pointer font-bold">능력치로 거르기{filtering ? " (켜짐)" : ""}</summary>
              <p className="text-[15px] text-white/75">
                넥슨 데이터센터에서 모은 카드 <span className="num">{meta.collected.toLocaleString()}</span>장에만 걸려요. 아직 모으지 않은 카드는 조건을 넣으면 결과에서 빠져요.
                OVR은 고른 포지션(안 고르면 카드 대표 포지션)의 1강 값이에요.
              </p>
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[15px]">
                <label className="block"><span className="font-bold">대표 포지션</span>
                  <select name="pos" defaultValue={params.pos ?? ""} className={field}>
                    <option value="">전체</option>
                    {POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <label className="block"><span className="font-bold">OVR 최소</span>
                  <input name="ovrMin" type="number" inputMode="numeric" min={1} max={300} defaultValue={params.ovrMin ?? ""} className={field} /></label>
                <label className="block"><span className="font-bold">OVR 최대</span>
                  <input name="ovrMax" type="number" inputMode="numeric" min={1} max={300} defaultValue={params.ovrMax ?? ""} className={field} /></label>
                <label className="block"><span className="font-bold">급여 최소</span>
                  <input name="payMin" type="number" inputMode="numeric" min={1} max={99} defaultValue={params.payMin ?? ""} className={field} /></label>
                <label className="block"><span className="font-bold">급여 최대</span>
                  <input name="payMax" type="number" inputMode="numeric" min={1} max={99} defaultValue={params.payMax ?? ""} className={field} /></label>
                <label className="block"><span className="font-bold">주발</span>
                  <select name="foot" defaultValue={params.foot ?? ""} className={field}>
                    <option value="">전체</option><option value="L">왼발</option><option value="R">오른발</option>
                  </select>
                </label>
                <label className="block col-span-2 sm:col-span-1"><span className="font-bold">특성</span>
                  <select name="trait" defaultValue={params.trait ?? ""} className={field}>
                    <option value="">전체</option>
                    {meta.traits.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </label>
              </div>
              {filtering && <Link href="/player" className="mt-3 inline-flex items-center min-h-[44px] font-bold underline underline-offset-4">조건 모두 지우기</Link>}
            </details>
          </form>
          {recent.length > 0 && (
            <nav aria-label="최근 시즌" className="mt-4 flex flex-wrap items-center gap-2 text-[15px]">
              <span className="text-white/75">최근 시즌</span>
              {recent.map((c) => (
                <Link key={c.id} href={`/player?class=${c.id}`} aria-current={c.id === params.classId ? "page" : undefined}
                  className={`inline-flex items-center min-h-[44px] px-3 border ${c.id === params.classId ? "border-lime bg-navy-2" : "border-white/25 hover:border-white/60"}`}>
                  <ClassBadge name={c.name} img={c.img} />
                </Link>
              ))}
            </nav>
          )}
        </div>
      </section>
      <div className="max-w-page mx-auto px-5 pb-16">
        {browsing && ranker.length > 0 ? (
          <section className="panel -mt-6 relative" aria-labelledby="ranker-title">
            <h2 id="ranker-title" className="panel-head text-lg mx-5 mt-5">랭커가 쓴 카드</h2>
            <p className="px-5 mt-1 pb-4 text-[15px] text-muted">
              공식경기 상위 랭커 경기에 나온 카드를 기록된 경기가 많은 순으로 보여 드려요. 찾는 선수가 있으면 위에서 이름이나 시즌으로 찾아 보세요.{" "}
              <Link href="/tier" className="font-bold text-lime-ink underline underline-offset-4">포지션별 티어 보기</Link>
            </p>
            <ol className="border-t border-line divide-y divide-line">
              {ranker.map((p) => (
                <li key={p.spid}>
                  <Link href={`/player/${p.spid}`} className={row}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="w-12 h-12 bg-bg object-cover object-top" src={playerImageUrl(p.spid)} alt="" loading="lazy" />
                    <span className="min-w-0">
                      <span className="font-bold">{p.name}</span>
                      <ClassBadge name={p.className} img={p.classImg} className="ml-2 text-lime-ink" />
                    </span>
                    <span className="text-[15px] text-muted text-right">주로 {p.positionName}<span className="block num">{p.matches}경기</span></span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ) : (
        <section className="panel -mt-6 relative" aria-labelledby="result-title">
          <h2 id="result-title" className="panel-head text-lg p-5">
            {params.q ? `"${params.q}" ` : ""}카드 <span className="num">{data.total.toLocaleString()}</span>장
            {filtering && <span className="block mt-1 text-[15px] font-normal text-muted">능력치 조건을 넣어서 수집된 카드만, OVR 높은 순이에요.</span>}
          </h2>
          {data.rows.length === 0 ? (
            <p className="px-5 pb-6 text-muted">찾는 선수가 없어요. 철자를 줄이거나 시즌을 &quot;모든 시즌&quot;으로 바꿔 보세요.</p>
          ) : (
            <ol className="border-t border-line divide-y divide-line">
              {data.rows.map((p) => (
                <li key={p.spid}>
                  <Link href={`/player/${p.spid}`} className={row}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="w-12 h-12 bg-bg object-cover object-top" src={playerImageUrl(p.spid)} alt="" loading="lazy" />
                    <span className="min-w-0">
                      <span className="font-bold">{p.name}</span>
                      <ClassBadge name={p.className} img={p.classImg} className="ml-2 text-lime-ink" />
                    </span>
                    {p.ovr !== null && p.position ? (
                      <span className="text-right text-[15px]">
                        <span className={`pos ${posKind(params.pos ?? p.position)}`}>{params.pos ?? p.position}</span> <span className="num text-lg font-bold">{p.ovr}</span>
                        <span className="block text-muted">급여 <span className="num">{p.pay ?? "–"}</span></span>
                      </span>
                    ) : (
                      <span aria-hidden className="text-muted">&rsaquo;</span>
                    )}
                  </Link>
                </li>
              ))}
            </ol>
          )}
          {pages > 1 && (
            <nav className="px-5 py-4 border-t border-line flex items-center justify-between gap-3" aria-label="쪽 이동">
              {params.page > 1 ? <Link className="min-h-[44px] inline-flex items-center font-bold text-lime-ink underline underline-offset-4" href={pageHref(params, params.page - 1)}>이전</Link> : <span />}
              <span className="num text-[15px] text-muted">{params.page} / {pages.toLocaleString()}</span>
              {params.page < pages ? <Link className="min-h-[44px] inline-flex items-center font-bold text-lime-ink underline underline-offset-4" href={pageHref(params, params.page + 1)}>다음</Link> : <span />}
            </nav>
          )}
        </section>
        )}
      </div>
    </>
  );
}

export default function PlayerSearchPage(props: PageProps<"/player">) {
  return (
    <main>
      <Suspense fallback={<p className="max-w-page mx-auto px-5 py-12">불러오는 중…</p>}>
        <Results searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
