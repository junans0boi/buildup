import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ClassBadge } from "@/components/ClassBadge";
import { CompareTray } from "@/components/CompareBasket";
import { MAX_LV, POSITIONS, type Position } from "@/lib/player/ability";
import { MAX_ADAPT } from "@/lib/teamcolor/real";
import { abilityFilterMeta, listClasses, listRankerCards, searchPlayers } from "@/lib/player/queries";
import { hasAbilityFilter, pageHref, PAGE_SIZE, parseSearchParams, playerImageUrl, shortClassName } from "@/lib/player/search";
import { groupClasses } from "@/lib/player/season";
import { colorIdsOf } from "@/lib/teamcolor/active";
import { colorRows } from "@/lib/teamcolor/queries";
import type { ColorRow } from "@/lib/teamcolor/real";
import { FilterGroups } from "./FilterGroups";
import { ResultList, type ListCard } from "./ResultList";
import s from "./player.module.css";

const SEARCH_ICON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9DAABB" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);

export const metadata = { title: "선수 찾기 - 빌드업" };

function Face({ spid }: { spid: number }) {
  return (
    <span className={s.face}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={playerImageUrl(spid)} alt="" loading="lazy" />
    </span>
  );
}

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
    return <p className="box p-5">선수 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
  }
  let rows: Map<number, ColorRow> = new Map();
  try {
    if (data.rows.length) rows = await colorRows(colorIdsOf(data.rows));
  } catch {
    // 팀컬러 표를 못 읽어도 목록은 보여 준다(팀컬러 고르기만 빠진다)
  }
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const groups = groupClasses(classes);
  const recent = groups.find((g) => g.kind === "special")?.items.slice(0, 8) ?? [];
  const enhance = [...rows.values()].filter((r) => r.category === "enhance" && r.minGrade !== null);
  const cards: ListCard[] = data.rows.map((p) => ({
    spid: p.spid, name: p.name, className: p.className, classImg: p.classImg,
    pos: ((params.pos ?? p.position) as Position | null) ?? null, stats: p.stats, positionOvr: p.positionOvr,
    own: (p.teamColors ?? []).flatMap((t) => rows.get(t.id) ?? []),
    pay: p.pay, height: p.height, weight: p.weight, footLeft: p.footLeft, footRight: p.footRight,
  }));
  const filterGroups = [
    {
      label: "능력치", on: (params.ovrMin ?? params.ovrMax ?? params.foot ?? params.trait) != null,
      body: (
        <>
          <label><span>OVR 최소</span><input name="ovrMin" type="number" inputMode="numeric" min={1} max={300} defaultValue={params.ovrMin ?? ""} className={s.sel} /></label>
          <label><span>OVR 최대</span><input name="ovrMax" type="number" inputMode="numeric" min={1} max={300} defaultValue={params.ovrMax ?? ""} className={s.sel} /></label>
          <label><span>주발</span>
            <select name="foot" defaultValue={params.foot ?? ""} className={s.sel}>
              <option value="">전체</option><option value="L">왼발</option><option value="R">오른발</option>
            </select>
          </label>
          <label><span>특성</span>
            <select name="trait" defaultValue={params.trait ?? ""} className={s.sel}>
              <option value="">전체</option>
              {meta.traits.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </>
      ),
    },
    {
      label: "포지션", on: params.pos !== null,
      body: (
        <label><span>대표 포지션</span>
          <select name="pos" defaultValue={params.pos ?? ""} className={s.sel}>
            <option value="">전체</option>
            {POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
      ),
    },
    {
      label: "급여", on: (params.payMin ?? params.payMax) != null,
      body: (
        <>
          <label><span>급여 최소</span><input name="payMin" type="number" inputMode="numeric" min={1} max={99} defaultValue={params.payMin ?? ""} className={s.sel} /></label>
          <label><span>급여 최대</span><input name="payMax" type="number" inputMode="numeric" min={1} max={99} defaultValue={params.payMax ?? ""} className={s.sel} /></label>
        </>
      ),
    },
    {
      label: "강화", on: params.lv > 1 || params.adapt > 1,
      body: (
        <>
          <label><span>강화(OVR 조건·카드 기본값)</span>
            <select name="lv" defaultValue={params.lv} className={s.sel}>
              {Array.from({ length: MAX_LV }, (_, i) => <option key={i} value={i + 1}>{i + 1}강</option>)}
            </select>
          </label>
          <label><span>적응도</span>
            <select name="a" defaultValue={params.adapt} className={s.sel}>
              {Array.from({ length: MAX_ADAPT }, (_, i) => <option key={i} value={i + 1}>{i + 1}단계 (+{i})</option>)}
            </select>
          </label>
        </>
      ),
    },
  ];
  return (
    <div className="grid gap-6">
      <form action="/player" role="search" className="grid gap-3">
        <div className="flex flex-wrap items-end gap-2">
          <label className="field flex-1 min-w-[14rem]">
            <span className="sr-only">선수 이름</span>
            {SEARCH_ICON}
            <input id="q" name="q" type="search" defaultValue={params.q} placeholder="선수 이름, 예: 케인" />
          </label>
          <label className="w-48 max-sm:flex-1"><span className="sr-only">시즌</span>
            <select name="class" defaultValue={params.classId ?? ""} className={s.sel}>
              <option value="">모든 시즌</option>
              {groups.map((g) => (
                <optgroup key={g.kind} label={`${g.label} (최신순)`}>
                  {g.items.map((c) => <option key={c.id} value={c.id}>{shortClassName(c.name)}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <button className="btn pri">검색</button>
        </div>
        <div className={s.filters}>
          <FilterGroups groups={filterGroups} />
          {filtering && <p className="mute text-[14px]">능력치 조건은 데이터센터에서 모은 카드 <span className="num">{meta.collected.toLocaleString()}</span>장에만 걸려요. <Link href="/player" className={s.link}>조건 모두 지우기</Link></p>}
        </div>
        {recent.length > 0 && (
          <nav aria-label="최근 시즌">
            <ul className="flex flex-wrap gap-2">
              {recent.map((c) => (
                <li key={c.id}>
                  <Link href={`/player?class=${c.id}`} aria-current={c.id === params.classId ? "page" : undefined} className="chip">
                    <ClassBadge name={c.name} img={c.img} />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </form>

      {browsing && ranker.length > 0 ? (
        <section aria-labelledby="ranker-title">
          <h2 id="ranker-title" className="text-[19px] font-extrabold">랭커가 쓴 카드</h2>
          <p className="mute mt-1 mb-3">
            공식경기 상위 랭커 경기에 나온 카드를 기록된 경기가 많은 순으로 보여 드려요. 찾는 선수가 있으면 이름이나 시즌으로 찾아 보세요. <Link href="/tier" className={s.link}>포지션별 티어 보기</Link>
          </p>
          <ol className={s.results}>
            {ranker.map((p) => (
              <li key={p.spid}>
                <Link href={`/player/${p.spid}`} className={s.res}>
                  <Face spid={p.spid} />
                  <span className="min-w-0">
                    <span className={s.t}><ClassBadge name={p.className} img={p.classImg} />{p.name}</span>
                    <span className={s.sub}>주로 {p.positionName}</span>
                  </span>
                  <span className={s.o}>{p.matches.toLocaleString()}<small className="mute">경기</small></span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section aria-labelledby="result-title">
          <h2 id="result-title" className="text-[19px] font-extrabold">
            {params.q ? `"${params.q}" ` : ""}카드 <span className="num">{data.total.toLocaleString()}</span>장
          </h2>
          <CompareTray className="mt-1 text-[15px]" />
          {filtering ? <p className="mute mt-1 mb-3">조건에 맞는 수집된 카드만, OVR 높은 순이에요. 카드를 누르면 고른 강화·적응도·팀컬러 그대로 상세로 가요.</p> : <p className="mute mt-1 mb-3">카드를 누르면 고른 강화·적응도·팀컬러 그대로 상세로 가요.</p>}
          {data.rows.length === 0 ? (
            <p className="mute">찾는 선수가 없어요. 철자를 줄이거나 시즌을 &quot;모든 시즌&quot;으로 바꿔 보세요.</p>
          ) : (
            <ResultList cards={cards} enhance={enhance} lv={params.lv} adapt={params.adapt} />
          )}
          {pages > 1 && (
            <nav className={s.pager} aria-label="쪽 이동">
              {params.page > 1 ? <Link href={pageHref(params, params.page - 1)}>이전</Link> : <span />}
              <span className="num mute">{params.page} / {pages.toLocaleString()}</span>
              {params.page < pages ? <Link href={pageHref(params, params.page + 1)}>다음</Link> : <span />}
            </nav>
          )}
        </section>
      )}
    </div>
  );
}

export default function PlayerSearchPage(props: PageProps<"/player">) {
  return (
    <main className="max-w-page mx-auto px-5 pt-8 pb-16">
      <div className={s.head}>
        <div>
          <h1>선수 찾기</h1>
          <p className="mute">이름이나 시즌으로 찾고, 강화 단계를 바꿔 가며 능력치를 비교해요.</p>
        </div>
      </div>
      <Suspense fallback={<p className="mute">불러오는 중…</p>}>
        <Results searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
