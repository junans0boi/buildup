import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { CompareTray } from "@/components/CompareBasket";
import type { Position } from "@/lib/player/ability";
import { abilityFilterMeta, cardDetailMeta, listClasses, listTeamColors, searchPlayers } from "@/lib/player/queries";
import { hasAbilityFilter, MAX_PAGES, pageHref, PAGE_SIZE, parseSearchParams, SORTS, type Sort } from "@/lib/player/search";
import { groupClasses } from "@/lib/player/season";
import { ResultList, type ListCard } from "./ResultList";
import { SearchForm, type ColorOption, type DetailOptions } from "./SearchForm";
import s from "./player.module.css";

export const metadata = { title: "선수 찾기 - 빌드업" };

async function Results({ searchParams }: { searchParams: PageProps<"/player">["searchParams"] }) {
  await connection();
  const params = parseSearchParams(await searchParams);
  const filtering = hasAbilityFilter(params);
  let data;
  let classes;
  let meta;
  try {
    [data, classes, meta] = await Promise.all([searchPlayers(params), listClasses(), abilityFilterMeta()]);
  } catch {
    return <p className="box p-5">선수 데이터를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p>;
  }
  let colors: ColorOption[] = [];
  try {
    colors = await listTeamColors();
  } catch {
    // 팀컬러 표를 못 읽어도 목록은 보여 준다(팀컬러 조건만 빠진다)
  }
  let details: DetailOptions = { leagues: [], clubs: [], nations: [], reputations: [] };
  try {
    details = await cardDetailMeta();
  } catch {
    // 마이그레이션 200 전이어도 목록은 보여 준다(리그·클럽·국적·명성 목록만 빈다)
  }
  const shown = Math.min(data.total, params.page * PAGE_SIZE);
  const cards: ListCard[] = data.rows.map((p) => ({
    spid: p.spid, name: p.name, className: p.className, classImg: p.classImg,
    pos: (p.position as Position | null) ?? null, stats: p.stats, positionOvr: p.positionOvr,
    pay: p.pay, height: p.height, weight: p.weight, footLeft: p.footLeft, footRight: p.footRight,
  }));
  const sortHref = (sort: Sort) => pageHref({ ...params, sort }, 1);
  return (
    <div className="grid gap-6">
      {/* key: 뒤로가기·초기화로 주소가 바뀌면 폼 입력도 주소 값으로 다시 맞춘다 */}
      <SearchForm key={pageHref(params, 1)} init={params} classes={groupClasses(classes).flatMap((g) => g.items)} traits={meta.traits} colors={colors} details={details} />

      <section aria-labelledby="result-title">
        <h2 id="result-title" className="text-[19px] font-extrabold">
          {params.q ? `"${params.q}" ` : ""}카드 <span className="num">{data.total.toLocaleString()}</span>장
        </h2>
        <CompareTray className="mt-1 text-[15px]" />
        {filtering && <p className="mute mt-1">세부 조건은 능력치를 모은 카드 <span className="num">{meta.collected.toLocaleString()}</span>장에만 걸려요.</p>}
        <nav aria-label="정렬" className="mt-3 mb-2">
          <ul className="flex flex-wrap gap-2">
            {(Object.keys(SORTS) as Sort[]).map((k) => (
              <li key={k}><Link href={sortHref(k)} scroll={false} aria-current={params.sort === k ? "page" : undefined} className="chip">{SORTS[k]}</Link></li>
            ))}
          </ul>
        </nav>
        {data.rows.length === 0 ? (
          <p className="mute">조건에 맞는 카드가 없어요. 조건을 줄여 보거나 <Link href="/player" className={s.link}>초기화</Link>해 보세요.</p>
        ) : (
          // key: 검색이 바뀌면 줄마다 고른 강화를 버린다(남겨 두면 옛 강화 OVR이 정렬과 어긋나 보인다). 더 보기는 그대로 둔다
          <ResultList key={pageHref(params, 1)} cards={cards} lv={params.lv} adapt={params.adapt} stat={params.sort === "speed" ? "속력" : params.sort === "accel" ? "가속력" : null} />
        )}
        {shown < data.total && (
          params.page < MAX_PAGES
            ? <Link href={pageHref(params, params.page + 1)} scroll={false} className={s.more}>더 보기 <span className="num mute">{shown.toLocaleString()} / {data.total.toLocaleString()}</span></Link>
            : <p className="mute mt-3">{shown.toLocaleString()}장까지 보여요. 조건을 더 좁혀 보세요.</p>
        )}
      </section>
    </div>
  );
}

export default function PlayerSearchPage(props: PageProps<"/player">) {
  return (
    <main className="max-w-page mx-auto px-5 pt-8 pb-16">
      <div className={s.head}>
        <div>
          <h1>선수 찾기</h1>
          <p className="mute">공식 데이터센터와 같은 조건으로 찾고, 강화 단계를 바꿔 가며 능력치를 비교해요.</p>
        </div>
      </div>
      <Suspense fallback={<p className="mute">불러오는 중…</p>}>
        <Results searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
