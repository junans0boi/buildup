import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ClassBadge } from "@/components/ClassBadge";
import { AddToCompare, CompareTray } from "@/components/CompareBasket";
import { MAX_LV, POSITIONS, posKind, statTone } from "@/lib/player/ability";
import { MAX_ADAPT } from "@/lib/teamcolor/real";
import { abilityFilterMeta, listClasses, listRankerCards, searchPlayers } from "@/lib/player/queries";
import { hasAbilityFilter, listBonus, pageHref, PAGE_SIZE, parseSearchParams, playerImageUrl, shortClassName } from "@/lib/player/search";
import { groupClasses } from "@/lib/player/season";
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
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const bonus = listBonus(params);
  const detailQuery = [params.lv > 1 ? `lv=${params.lv}` : "", params.adapt > 1 ? `a=${params.adapt}` : ""].filter(Boolean).join("&").replace(/^(?=.)/, "?");
  const groups = groupClasses(classes);
  const recent = groups.find((g) => g.kind === "special")?.items.slice(0, 8) ?? [];
  // 포지션 말고 다른 능력치 조건이 있으면 접힌 칸을 연다
  const moreOpen = filtering && (params.ovrMin ?? params.ovrMax ?? params.payMin ?? params.payMax ?? params.foot ?? params.trait) != null;
  return (
    <div className={s.grid}>
      <div>
        <form action="/player" role="search">
          <label className="field">
            <span className="sr-only">선수 이름</span>
            {SEARCH_ICON}
            <input id="q" name="q" type="search" defaultValue={params.q} placeholder="예: 케인" />
          </label>
          <p className="mute text-[15px] mt-2">이름을 넣으면 그 선수의 카드를 모두 보여 드려요.</p>
          <div className={s.filters}>
            <div className={s.row2}>
              <label><span>시즌</span>
                <select name="class" defaultValue={params.classId ?? ""} className={s.sel}>
                  <option value="">모든 시즌</option>
                  {groups.map((g) => (
                    <optgroup key={g.kind} label={`${g.label} (최신순)`}>
                      {g.items.map((c) => <option key={c.id} value={c.id}>{shortClassName(c.name)}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
              <label><span>대표 포지션</span>
                <select name="pos" defaultValue={params.pos ?? ""} className={s.sel}>
                  <option value="">전체</option>
                  {POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
            </div>
            <div className={s.row2}>
              <label><span>강화</span>
                <select name="lv" defaultValue={params.lv} className={s.sel}>
                  {Array.from({ length: MAX_LV }, (_, i) => <option key={i} value={i + 1}>{i + 1}강</option>)}
                </select>
              </label>
              <label><span>적응도</span>
                <select name="a" defaultValue={params.adapt} className={s.sel}>
                  {Array.from({ length: MAX_ADAPT }, (_, i) => <option key={i} value={i + 1}>{i + 1}단계 (+{i})</option>)}
                </select>
              </label>
            </div>
            <details open={moreOpen} className={s.more}>
              <summary>능력치로 거르기(OVR·급여·주발·특성){moreOpen ? " (켜짐)" : ""}</summary>
              <div className="grid gap-3 pb-1">
                <div className={s.row2}>
                  <label><span>OVR 최소</span><input name="ovrMin" type="number" inputMode="numeric" min={1} max={300} defaultValue={params.ovrMin ?? ""} className={s.sel} /></label>
                  <label><span>OVR 최대</span><input name="ovrMax" type="number" inputMode="numeric" min={1} max={300} defaultValue={params.ovrMax ?? ""} className={s.sel} /></label>
                </div>
                <div className={s.row2}>
                  <label><span>급여 최소</span><input name="payMin" type="number" inputMode="numeric" min={1} max={99} defaultValue={params.payMin ?? ""} className={s.sel} /></label>
                  <label><span>급여 최대</span><input name="payMax" type="number" inputMode="numeric" min={1} max={99} defaultValue={params.payMax ?? ""} className={s.sel} /></label>
                </div>
                <div className={s.row2}>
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
                </div>
              </div>
            </details>
            <p className="mute text-[15px]">
              포지션·OVR·급여·주발·특성은 넥슨 데이터센터에서 모은 카드 <span className="num">{meta.collected.toLocaleString()}</span>장에만 걸려요. 아직 모으지 않은 카드는 조건을 넣으면 결과에서 빠져요.
              OVR은 고른 포지션(안 고르면 카드 대표 포지션)의 1강 값에 고른 강화·적응도를 더한 값이에요. 팀컬러는 카드마다 달라 선수 상세에서 골라 보세요.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn pri">검색</button>
              {filtering && <Link href="/player" className={s.link}>조건 모두 지우기</Link>}
            </div>
          </div>
        </form>
        {recent.length > 0 && (
          <nav aria-label="최근 시즌" className="mt-5">
            <p className="mute text-[15px] mb-2">최근 시즌</p>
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
      </div>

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
          {filtering ? <p className="mute mt-1 mb-3">능력치 조건을 넣어서 수집된 카드만, OVR 높은 순이에요.</p> : <div className="mb-3" />}
          {data.rows.length === 0 ? (
            <p className="mute">찾는 선수가 없어요. 철자를 줄이거나 시즌을 &quot;모든 시즌&quot;으로 바꿔 보세요.</p>
          ) : (
            <ol className={s.results}>
              {data.rows.map((p) => {
                const pos = params.pos ?? p.position;
                const ovr = p.ovr === null ? null : p.ovr + bonus;
                return (
                  <li key={p.spid} className="flex items-center gap-2">
                    <Link href={`/player/${p.spid}${detailQuery}`} className={`${s.res} flex-1 min-w-0`}>
                      <Face spid={p.spid} />
                      <span className="min-w-0">
                        <span className={s.t}><ClassBadge name={p.className} img={p.classImg} />{p.name}</span>
                        <span className={s.sub}>{shortClassName(p.className)}{p.pay != null && `, 급여 ${p.pay}`}</span>
                      </span>
                      {ovr !== null && pos ? (
                        <span className={`${s.o} ${statTone(ovr).cls}`}>{ovr}<small style={{ color: `var(--${posKind(pos)})` }}>{pos}</small></span>
                      ) : (
                        <span aria-hidden className="mute">&rsaquo;</span>
                      )}
                    </Link>
                    <AddToCompare spid={p.spid} compact className="chip shrink-0" />
                  </li>
                );
              })}
            </ol>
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
