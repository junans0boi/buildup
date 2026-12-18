import { divisionName } from "@/lib/record/division";
import type { Metadata } from "next";
import Link from "next/link";
import { SwitchArea, SwitchBody, SwitchLink } from "@/components/ModeSwitch";
import { LinkPending } from "@/components/LinkPending";
import { Suspense } from "react";
import { connection } from "next/server";
import { Term } from "@/components/Term";
import { createPool } from "@/db/pool";
import { concededPatterns, concededTip } from "@/lib/analysis/conceded";
import { controllerLabel, diagnose, formationOf, GAP, groupBy, MIN_CONCEDED, MIN_GAMES, MIN_RANKER_APPEARANCES, MIN_SAMPLE, rankerKey, rankerMetrics, strengthText, teamMetrics, weaknessText, type Metric, type RankerMap } from "@/lib/analysis/diagnose";
import { alternatives, candidatesFor, lastLineup, lastSquad, MAX_REPLACE, metricValue, MIN_PLAYER_GAMES, pickReplacements, playerChecks, reasonText, type ColorMap, type RankerRow } from "@/lib/analysis/improve";
import type { TeamColor } from "@/lib/datacenter/parse";
import { DailyLimitError } from "@/lib/nexon/client";
import type { RankerStats } from "@/lib/nexon/ranker";
import { MATCH_COUNTS, NicknameNotFoundError, createRecordApi } from "@/lib/nexon/record";
import { nexon } from "@/lib/nexon/server";
import { ovrPos } from "@/lib/record/lineup";
import { MATCH_TYPES, pickSides, playerStats, summarize, type Played } from "@/lib/record/stats";
import { squadCards, type SquadCard } from "@/lib/squad/queries";
import { colorRows } from "@/lib/teamcolor/queries";
import { choose, colorIdsOf, judge, parsePick } from "@/lib/teamcolor/active";
import { FULL_SAMPLE } from "@/lib/tier/tier";
import { TeamColorPicker } from "@/components/TeamColorPicker";
import { NowCard, SwapCandidates } from "./SwapCandidates";
import { LOAD_NOTE, LookupHelp, loadSeconds } from "../../record/LookupHelp";
import { PlayerTable } from "../../record/PlayerTable";
import { SearchForm } from "../../record/SearchForm";
import { NowDivision } from "../../record/NowDivision";
import { WinRateCalc } from "../WinRateCalc";
import "../../record/record.css";

export const metadata: Metadata = { title: "플레이 분석 - 빌드업" };

// 분석할 경기 종류(?mode=manager면 감독모드). 고른 종류는 전적 화면과 같은 20·50·100판(캐시 공유), 다른 종류는 성적 표만 그려서 10판으로 호출을 아낀다.
const MODES = { official: { id: 50, label: "공식경기" }, manager: { id: 52, label: "감독모드" } } as const;
type Mode = keyof typeof MODES;
type TcPick = ReturnType<typeof parsePick>;
const OTHER_COUNT = 10;

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

async function load(nickname: string, count: number, type: number, pick: TcPick) {
  const pool = createPool();
  try {
    const api = createRecordApi(nexon(), pool);
    const ouid = await api.findOuid(nickname);
    const [profile, divisions] = await Promise.all([api.profile(ouid), api.maxDivisions(ouid)]);
    const byType = await Promise.all(
      MATCH_TYPES.map(async (t) => {
        const ids = t.id === type ? await api.recentMatchIds(ouid, t.id, count) : await api.matchIds(ouid, t.id, OTHER_COUNT);
        const details = await Promise.all(ids.map((id) => api.matchDetail(id)));
        const played = details.flatMap((m) => pickSides(m, ouid) ?? []);
        return { ...t, played, skipped: ids.length - played.length };
      }),
    );
    const { played: official, skipped } = byType.find((t) => t.id === type)!;
    const spIds = [...new Set(official.flatMap((p) => p.me.players.map((x) => x.spId)))];
    const rk = await pool.query("select spid, position, stats, create_date from ranker_stat where match_type = $1 and match_count > 0 and spid = any($2::int[])", [type, spIds]);
    const ranker: RankerMap = new Map(rk.rows.map((r) => [rankerKey(r.spid as number, r.position as number), r.stats as RankerStats]));
    // 교체 추천(15단계): 교체할 선수의 포지션만 ranker_stat에서 후보를 고른다.
    const lineup = lastLineup(official);
    const { replace, held } = pickReplacements(playerChecks(official, ranker));
    const rkRows: RankerRow[] = replace.length === 0 ? [] : (await pool.query(
      "select spid, position, match_count, stats from ranker_stat where match_type = $1 and position = any($2::int[]) and match_count >= $3",
      [type, [...new Set(replace.map((c) => c.position))], FULL_SAMPLE],
    )).rows.map((r) => ({ spid: r.spid as number, position: r.position as number, matchCount: r.match_count as number, stats: r.stats as RankerStats }));
    // 적용 팀컬러(17단계 3): 선발 11명의 소속 팀컬러와 team_color 표로 켜지는 단계를 센다.
    const lineupCards = await squadCards(lineup.map((x) => x.spId));
    const rows = await colorRows(colorIdsOf(lineupCards.values()));
    const judged = judge(lineup.map((x) => ({ spid: x.spId, grade: x.grade, teamColors: lineupCards.get(x.spId)?.teamColors ?? null })), rows);
    const choice = choose(judged, pick.pick);
    // 후보 풀의 팀컬러(데이터센터에서 받은 카드만)
    const poolColors = rkRows.length === 0 ? [] : (await pool.query("select spid, team_colors from datacenter_player where spid = any($1::int[])", [rkRows.map((r) => r.spid)])).rows;
    const colors: ColorMap = new Map(poolColors.map((r) => [r.spid as number, r.team_colors as TeamColor[] | null]));
    const swaps = replace.map((check) => ({ check, ...candidatesFor(check, rkRows, lastSquad(official).map((x) => x.spId), colors, choice.affiliation) }));
    const [playerRows, posRows, swapCards] = await Promise.all([
      pool.query("select spid, name from meta_player where spid = any($1::int[])", [spIds]),
      pool.query("select id, name from meta_position"),
      squadCards(swaps.flatMap((s) => s.list.map((x) => x.spid))),
    ]);
    const cards = new Map([...lineupCards, ...swapCards]);
    const color = { judged, choice, row: choice.affiliation ? rows.get(choice.affiliation.id) ?? null : null, inUrl: pick.inUrl };
    return {
      profile,
      division: divisions.find((d) => d.matchType === type),
      byType,
      official,
      skipped,
      ranker,
      improve: { lineup, swaps, held, cards, color },
      playerNames: new Map<number, string>(playerRows.rows.map((r) => [r.spid, r.name])),
      positionNames: new Map<number, string>(posRows.rows.map((r) => [r.id, r.name])),
    };
  } finally {
    await pool.end();
  }
}
type Loaded = Awaited<ReturnType<typeof load>>;

export default function AnalysisPage({ params, searchParams }: PageProps<"/analysis/[nickname]">) {
  return (
    <main className="max-w-page mx-auto px-5 pt-7 pb-14">
      <Suspense fallback={<Shell nickname="" note={`경기 기록을 모으는 중이에요. 고른 경기 종류 말고도 경기 종류마다 ${OTHER_COUNT}판씩 더 봐요. ${LOAD_NOTE}`} />}>
        <Result params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Result({ params, searchParams }: Pick<PageProps<"/analysis/[nickname]">, "params" | "searchParams">) {
  await connection(); // 요청 때마다 Open API·DB를 쓴다
  const nickname = decode((await params).nickname);
  const rawN = Number((await searchParams).n);
  const count = MATCH_COUNTS.find((n) => n === rawN) ?? MATCH_COUNTS[0];
  const mode: Mode = (await searchParams).mode === "manager" ? "manager" : "official";
  const pick = parsePick(await searchParams);
  const self = `/analysis/${encodeURIComponent(nickname)}${query(count, mode)}`;
  let data: Loaded;
  try {
    data = await load(nickname, count, MODES[mode].id, pick);
  } catch (e) {
    if (e instanceof NicknameNotFoundError) return <Shell nickname={nickname} note="닉네임을 찾을 수 없어요. 위 칸에서 고쳐 다시 검색해 주세요." help={{ notFound: true, retryHref: self }} />;
    if (e instanceof DailyLimitError) return <Shell nickname={nickname} note="오늘 조회할 수 있는 횟수를 모두 썼어요. 내일 다시 이용해 주세요." help={{ notFound: false, retryHref: self }} />;
    console.error("플레이 분석 실패", e);
    return <Shell nickname={nickname} note="기록을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요." help={{ notFound: false, retryHref: self }} />;
  }
  return <Analysis nickname={nickname} count={count} mode={mode} data={data} />;
}

const query = (n: number, mode: Mode) => `?n=${n}${mode === "manager" ? "&mode=manager" : ""}`;

function Shell({ nickname, note, help }: { nickname: string; note: string; help?: { notFound: boolean; retryHref: string } }) {
  return (
    <>
      <SearchForm defaultValue={nickname} base="/analysis" button="분석하기" />
      <p className="mt-8 text-lg font-bold" role="status">{note}</p>
      {help && <LookupHelp {...help} />}
    </>
  );
}

function Analysis({ nickname, count, mode, data }: { nickname: string; count: number; mode: Mode; data: Loaded }) {
  const label = MODES[mode].label;
  const { profile, division, byType, official, skipped, ranker, improve, playerNames, positionNames } = data;
  const nick = encodeURIComponent(nickname);
  const conceded = concededPatterns(official);
  // 받은 판 수가 요청보다 적으면 더 오래된 경기가 없다.
  const more = official.length + skipped < count ? [] : MATCH_COUNTS.filter((n) => n > count);
  const sum = summarize(official);
  const enough = sum.realCount >= MIN_GAMES;
  const team = teamMetrics(official);
  const rk = rankerMetrics(official, ranker);
  const { weak, strong } = diagnose([...team, ...rk.metrics]);
  const headline = !enough
    ? `끝까지 한 ${label}가 ${sum.realCount}판이라 진단하기엔 적어요. ${MIN_GAMES}판 이상 쌓이면 다시 와 주세요.`
    : weak.length === 0
      ? "비교한 지표에서 뚜렷한 약점이 보이지 않아요. 아래 성적표로 경기 종류별 흐름을 확인해 보세요."
      : `'${weak[0].label}'부터 고쳐 보세요. 기준보다 아쉬운 점 ${weak.length}개와 좋은 점 ${strong.length}개를 찾았어요.`;

  return (
    <>
      <SearchForm defaultValue={nickname} base="/analysis" button="분석하기" suffix={mode === "manager" ? "?mode=manager" : ""} />
      <SwitchArea current={`${mode}-${count}`}>
      <nav className="mt-6 flex flex-wrap gap-2" aria-label="경기 종류">
        {(Object.keys(MODES) as Mode[]).map((m) => (
          <SwitchLink key={m} k={`${m}-${count}`} href={`/analysis/${encodeURIComponent(nickname)}${query(count, m)}`} on="btn pri" off="btn ghost" pendingLabel={`${MODES[m].label} 분석 중…`}>{MODES[m].label}</SwitchLink>
        ))}
      </nav>
      <SwitchBody>
      <div className="rc-l3 mt-6">
        <NowDivision nickname={profile.nickname} best={division} px={72} />
        <div className="rc-l3-k"><span className="num">LV {profile.level}</span><small>구단주 레벨</small></div>
        <div className="rc-l3-b">
          <h1>{profile.nickname}<span className="sr-only">의 플레이 분석</span></h1>
          <p>플레이 분석, 최근 {label} {sum.total}판{division && `, 역대 최고 ${divisionName(division.division)}`}</p>
        </div>
        <div className="rc-l3-t">플레이 분석</div>
      </div>
      <p className="rc-lead mt-6 max-w-3xl">{headline}</p>
      <ol className="rc-steps mt-5 max-w-3xl" aria-label="지금 할 일">
        <li className="done">1. 닉네임 넣기</li>
        <li aria-current="step">2. 약점 확인</li>
        <li>3. 처방대로 해 보기</li>
        <li>4. 승률 계산해 보기</li>
      </ol>
      <p className="mt-5 flex flex-wrap gap-2">
        <Link href={`/record/${nick}`} className="btn ghost">경기별 전적<LinkPending /></Link>
        <Link href={`/analysis/${nick}/history`} className="btn ghost">스쿼드 히스토리<LinkPending /></Link>
      </p>

      <div className="mt-8 space-y-8">
        <p className="text-mute">
          최근 <Term name={label} /> <span className="num">{sum.total}</span>판 중 끝까지 한 <span className="num">{sum.realCount}</span>판을 봤어요{skipped > 0 && `(상대 기록이 없거나 같은 계정끼리 붙은 ${skipped}판은 뺐어요)`}. 기준은 두 가지예요. 하나는 <b className="text-chalk">같은 경기에서 만난 상대들</b>의 합계(비슷한 실력끼리 붙으니까요), 다른 하나는 <b className="text-chalk">같은 선수를 같은 포지션에 쓴 <Term name="랭커" /></b>의 경기당 평균이에요.
          {" "}내 선수 출전 <span className="num">{rk.appearances}</span>번 중 <span className="num">{rk.covered}</span>번에 랭커 기록이 있었어요{rk.covered < MIN_RANKER_APPEARANCES ? `. ${MIN_RANKER_APPEARANCES}번보다 적어 랭커 비교는 뺐어요.` : "."}
        </p>
        {more.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {more.map((n) => (
              <SwitchLink key={n} k={`${mode}-${n}`} href={`/analysis/${nick}${query(n, mode)}`} on="btn ghost" pendingLabel={`${label} ${n}판으로 분석 중…`}>{label} {n}판으로 보기</SwitchLink>
            ))}
            <p className="text-mute">판이 많을수록 우연이 줄어요. 처음 여는 판은 한 판씩 불러와서 {more.map((n) => `${n}판은 최대 약 ${loadSeconds(n)}초`).join(", ")} 걸려요.</p>
          </div>
        )}

        {enough && (
          <>
            <section className="rc-panel" aria-labelledby="d-h">
            <header><h2 id="d-h">장점과 단점</h2></header>
            <div className="p-5">
              <p className="text-mute">기준보다 {GAP * 100}% 넘게 좋은 것은 장점, 기준보다 나쁜 것은 차이가 큰 순서로 3개까지 보여 드려요. 표본이 적은 지표는 판단하지 않았어요.</p>
              <div className="mt-5 grid md:grid-cols-2 gap-x-10 gap-y-6">
                <div>
                  <h3 className="font-bold text-amber">잘하는 점</h3>
                  {strong.length === 0 ? <p className="mt-3 text-mute">기준보다 뚜렷하게 좋은 지표는 없었어요.</p> : <dl className="mt-3 space-y-4">{strong.map((m) => <Bars key={m.key} m={m} note={strengthText(m)} />)}</dl>}
                </div>
                <div>
                  <h3 className="font-bold text-warn">아쉬운 점</h3>
                  {weak.length === 0 ? <p className="mt-3 text-mute">기준보다 뚜렷하게 나쁜 지표는 없었어요.</p> : <dl className="mt-3 space-y-4">{weak.map((m) => <Bars key={m.key} m={m} bad note={weaknessText(m).evidence} />)}</dl>}
                </div>
              </div>
              <details className="mt-6">
                <summary className="cursor-pointer font-bold text-amber min-h-11 flex items-center">비교한 지표 모두 보기 ({team.length + rk.metrics.length}개)</summary>
                <table className="mt-3 w-full text-left">
                  <thead className="text-mute"><tr><th className="py-1 font-semibold">지표</th><th className="font-semibold">나</th><th className="font-semibold">기준</th><th className="font-semibold">표본</th></tr></thead>
                  <tbody>
                    {[...team, ...rk.metrics].map((m) => (
                      <tr key={m.key} className="border-t border-rule">
                        <td className="py-1.5">{m.label} <span className="text-mute">({m.basis === "랭커" ? "랭커" : "상대"}{m.higherBetter ? "" : ", 낮을수록 좋음"})</span></td>
                        <td className="num">{fmt(m, m.me)}</td>
                        <td className="num">{fmt(m, m.base)}</td>
                        <td className="num text-mute">{m.sample}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
              </div>
            </section>

            {weak.length > 0 && (
              <section className="rc-panel" aria-labelledby="w-h">
                <header className="warn"><h2 id="w-h">약점 {weak.length}개와 고치는 방법</h2></header>
                <div className="px-5 pt-4">
                  <p className="text-mute">기준과 차이가 큰 순서예요. 이 차이가 승패에 얼마나 영향을 줬는지는 계산하지 않았어요.</p>
                </div>
                <ol className="mt-4 divide-y divide-rule border-t border-rule">
                  {weak.map((m, i) => {
                    const t = weaknessText(m);
                    return (
                      <li key={m.key} className="px-5 py-6 grid md:grid-cols-[44px_1fr_1fr] gap-x-6 gap-y-3">
                        <span className="rc-rank bg-warn text-[#1A0708]" aria-label={`${i + 1}순위`}>{i + 1}</span>
                        <div>
                          <p className="text-lg font-extrabold">{t.headline}</p>
                          {m.mild && <p className="text-mute">기준과 차이가 {GAP * 100}%보다 작아 우연일 수 있어요.</p>}
                          <p className="text-mute">{t.evidence}</p>
                        </div>
                        <div className="rc-tip self-start">
                          <p className="font-bold">이렇게 해 보세요</p>
                          <p className="mt-1">{t.tip}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <div className="px-5 py-4 border-t border-rule">
                  <p className="font-bold">목표</p>
                  <p>다음 10판 목표는 &lsquo;{weak[0].label}&rsquo; <span className="num">{fmt(weak[0], weak[0].base)}</span>예요. 비교 기준의 값이에요.</p>
                  <p className="text-mute">처방은 일반적인 조작 요령이에요. 효과를 검증한 값이 아니에요(비공식).</p>
                </div>
              </section>
            )}
          </>
        )}

        {enough && <Improve label={label} storageKey={`buildup.tc.${mode}.${nickname}`} data={improve} name={(id) => playerNames.get(id) ?? improve.cards.get(id)?.name ?? `선수 ${id}`} positionNames={positionNames} />}

        <section className="rc-panel" aria-labelledby="g-h">
            <header><h2 id="g-h">먼저 막아야 할 실점{conceded.top.length > 0 && ` ${conceded.top.length}가지`}</h2></header>
            <div className="p-5">
          <p className="text-mute">끝까지 한 {label}에서 먹은 골 <span className="num">{conceded.total}</span>골을 시간대(15분), 슛 유형, 위치로 묶었어요. 각 묶음에서 가장 많은 것을 골 수 순서로 보여 드려요.</p>
          {conceded.top.length === 0 ? (
            <p className="mt-4 text-mute">먹은 골이 {MIN_CONCEDED}골보다 적어 묶어 보기엔 적어요.</p>
          ) : (
            <>
              <ol className="mt-4 divide-y divide-rule border-y border-rule">
                {conceded.top.map((g, i) => (
                  <li key={g.dim} className="py-4 grid md:grid-cols-[44px_1fr_1fr] gap-x-6 gap-y-2">
                    <span className="rc-rank bg-warn text-[#1A0708]" aria-label={`${i + 1}순위`}>{i + 1}</span>
                    <div>
                      <p className="text-lg font-extrabold">{g.dim}: {g.key}</p>
                      <p className="text-mute">먹은 골 {conceded.total}골 중 <span className="num">{g.count}</span>골(<span className="num">{g.share}%</span>)이에요.</p>
                    </div>
                    <div className="rc-tip self-start"><p>{concededTip(g)}</p></div>
                  </li>
                ))}
              </ol>
              <details className="mt-4">
                <summary className="cursor-pointer font-bold text-amber min-h-11 flex items-center">묶음별 실점 모두 보기</summary>
                <dl className="mt-3 grid md:grid-cols-3 gap-6">
                  {([["시간대", conceded.byTime], ["유형", conceded.byType], ["위치", conceded.byZone]] as const).map(([dim, rows]) => (
                    <div key={dim}>
                      <dt className="font-bold">{dim}</dt>
                      {rows.map((r) => <dd key={r.key} className="flex justify-between"><span>{r.key}</span><span className="num">{r.count}골 ({r.share}%)</span></dd>)}
                    </div>
                  ))}
                </dl>
                <p className="mt-2 text-mute">시간은 경기 기록의 시간값을 분으로 바꾼 추정이고, 위치의 &ldquo;정면&rdquo;은 골 에어리어 폭 안쪽이에요(비공식). 15분 묶음은 6개라 고르게 먹으면 한 묶음이 17% 안팎이에요.</p>
              </details>
            </>
          )}
          </div>
        </section>

        <section className="rc-panel" aria-labelledby="p-h">
            <header><h2 id="p-h">내 선수별 성적표</h2></header>
            <div className="p-5">
          <p className="text-mute">끝까지 한 {label} <span className="num">{sum.realCount}</span>판에서 뛴 선수예요. 교체로 들어와 뛴 경기도 출전에 넣었고, 출전 3판 미만은 흐리게 보여요. 이름을 누르면 선수 정보로 가요.</p>
          <PlayerTable rows={playerStats(official)} name={(id) => playerNames.get(id) ?? `선수 ${id}`} positionNames={positionNames} />
          </div>
        </section>

        <section className="rc-panel" aria-labelledby="s-h">
            <header><h2 id="s-h">전술과 상대별 성적</h2></header>
            <div className="p-5">
          <p className="text-mute">
            <Term name="포메이션" />은 경기 기록에 따로 없어서, 선발 선수 포지션으로 수비·수비형 미드·미드·공격형 미드·공격 인원을 세어 추정했어요(비공식). 경기 중 바꾼 전술은 마지막 배치로 잡혀요.
          </p>
          <div className="mt-5 grid md:grid-cols-2 gap-x-10 gap-y-8">
            <div>
              <h3 className="font-bold">내 포메이션별 승률 ({label})</h3>
              <Groups rows={groupBy(official, (p: Played) => formationOf(p.me.players) ?? "알 수 없음(몰수 등)")} />
            </div>
            <div>
              <h3 className="font-bold">상대 포메이션별 승률 ({label})</h3>
              <Groups rows={groupBy(official, (p: Played) => formationOf(p.opp.players) ?? "알 수 없음(몰수 등)")} />
            </div>
            {/* 감독모드는 AI끼리 붙어서 컨트롤러가 의미 없다 */}
            {mode === "official" && (
              <div>
                <h3 className="font-bold">상대 컨트롤러별 승률 ({label})</h3>
                <Groups rows={groupBy(official, (p: Played) => (p.opp.endType === 2 ? "상대가 나간 경기(몰수)" : controllerLabel(p.opp.controller)))} />
              </div>
            )}
            <div>
              <h3 className="font-bold">경기 종류별 승률</h3>
              <Groups rows={byType.filter((t) => t.played.length > 0).map((t) => ({ key: t.label, ...summarize(t.played) }))} />
              <p className="mt-2 text-mute">{label}는 최근 {count}판, 나머지는 최근 {OTHER_COUNT}판까지 봤어요.</p>
            </div>
          </div>
          <p className="mt-4 text-mute">괄호는 경기 수예요. 5판보다 적으면 우연이 클 수 있어서 흐리게 보여 드려요. 비긴 경기도 판 수에 넣었어요.</p>
          </div>
        </section>

        <section className="rc-panel" aria-labelledby="c-h">
            <header><h2 id="c-h">승률 계산기</h2></header>
            <div className="p-5">
          <p className="text-mute">목표 승률까지 몇 판을 더 해야 하는지 계산해요. 처음 값은 최근 {label} 기록이에요. 비긴 경기는 이기지 못한 판으로 세요.</p>
          <WinRateCalc wins={sum.win} games={Math.max(sum.total, 1)} />
          <p className="mt-2 text-mute">앞으로 예상 승률은 약점을 고친 뒤의 기대치예요. 목표보다 높게 넣어야 닿을 수 있어요.</p>
          </div>
        </section>

        <section className="text-mute" aria-labelledby="u-h">
          <h2 id="u-h" className="font-bold text-chalk">비공식 기준</h2>
          <p className="mt-1">아래 값은 공식 근거 없이 빌드업이 정한 값이에요. 표본이 쌓이면 바꿀 수 있어요.</p>
          <ul className="mt-1 list-disc pl-5">
            <li>기준보다 {GAP * 100}% 넘게 좋으면 장점, 나쁘면 뚜렷한 약점으로 봐요. 그보다 작은 차이는 &ldquo;차이는 작지만&rdquo;으로 표시해요.</li>
            <li>슛·패스·태클·드리블은 {MIN_SAMPLE}번, 실점 비율은 먹은 골 {MIN_CONCEDED}골, 경기는 {MIN_GAMES}판, 랭커 비교는 선수 출전 {MIN_RANKER_APPEARANCES}번보다 적으면 판단하지 않아요.</li>
            <li>포메이션은 선발 포지션으로 센 추정이에요.</li>
            <li>골 시간(75분 이후)은 경기 기록의 시간값을 분으로 바꾼 추정이라 몇 분 어긋날 수 있어요.</li>
            <li>고치는 방법은 일반적인 조작 요령이고, 효과를 검증하지 않았어요.</li>
          </ul>
        </section>
      </div>
      </SwitchBody>
      </SwitchArea>
    </>
  );
}

/** 교체 추천: 교체할 선수 1~3명과 근거, 대체 후보 3명(시세는 누른 카드만), 교체 말고 해 볼 것. */
function Improve({ label, storageKey, data, name, positionNames }: { label: string; storageKey: string; data: Loaded["improve"]; name: (spId: number) => string; positionNames: Map<number, string> }) {
  const { lineup, swaps, held, cards, color } = data;
  const posName = (p: number) => positionNames.get(p) ?? String(p);
  const formation = formationOf(lineup) ?? undefined;
  return (
    <section className="rc-panel" aria-labelledby="x-h">
      <header className={swaps.length > 0 ? "warn" : ""}><h2 id="x-h">교체 추천{swaps.length > 0 && ` ${swaps.length}명`}</h2></header>
      <div className="px-5 pt-4">
        {lineup.length > 0 && <TeamColorPicker storageKey={storageKey} judged={color.judged} chosen={{ affiliation: color.choice.affiliation?.id ?? null, feature: color.choice.feature?.id ?? null }} inUrl={color.inUrl} />}
        <p className="mt-3 text-mute">마지막 {label} 선발(골키퍼 제외)을 최근 경기 기록으로 봤어요. 같은 카드를 같은 포지션에 쓴 <Term name="랭커" /> 기록이 있는 출전이 {MIN_PLAYER_GAMES}경기 이상이면 랭커 평균과, 아니면 우리 팀 같은 줄(공격·미드·수비) 다른 선수 평균과 비교해요. 평점은 랭커 기록에 없어 늘 팀 평균과 비교해요. 기준보다 {GAP * 100}% 넘게 밀리는 선수만 차이가 큰 순서로 {MAX_REPLACE}명까지 보여 드려요.</p>
      </div>
      {swaps.length === 0 ? (
        <p className="px-5 py-4 text-mute">기준보다 뚜렷하게 밀리는 선발 선수가 없어요.</p>
      ) : (
        <ol className="mt-4 divide-y divide-rule border-t border-rule">
          {swaps.map(({ check: c, by, list }, i) => {
            const nm = name(c.spId);
            const others = c.metrics.filter((m) => m.gap < 0 && m !== c.worst).sort((a, b) => a.gap - b.gap).slice(0, 2);
            return (
              <li key={c.spId} className="px-5 py-6 grid md:grid-cols-[44px_auto_1fr] gap-x-6 gap-y-4">
                <span className="rc-rank bg-warn text-[#1A0708]" aria-label={`${i + 1}순위`}>{i + 1}</span>
                <div className="pt-4">
                  <NowCard player={{ spid: c.spId, grade: c.grade, name: nm, stats: cards.get(c.spId)?.ability?.stats ?? null, ovr1: ovr1(cards.get(c.spId), posName(c.position)), teamColors: cards.get(c.spId)?.teamColors ?? null }}
                    pos={ovrPos(posName(c.position))} posName={posName(c.position)} choice={color.choice} pay={cards.get(c.spId)?.ability?.pay ?? null}
                    season={cards.get(c.spId) ? { name: cards.get(c.spId)!.className, img: cards.get(c.spId)!.classImg } : undefined} />
                </div>
                <div>
                  <p className="text-lg font-extrabold">{reasonText(nm, c.worst!)}</p>
                  {others.map((m) => <p key={m.key} className="text-mute">{reasonText(nm, m)}</p>)}
                  <p className="text-mute">선발 <span className="num">{c.games}</span>경기, 그중 랭커 기록이 있는 출전 <span className="num">{c.rankerGames}</span>경기예요.</p>

                  <h3 className="mt-5 font-bold">대체 후보{by.label && ` (${by.label} 높은 순)`}</h3>
                  {list.length === 0 ? (
                    <p className="mt-2 text-mute">같은 포지션({posName(c.position)}){color.choice.affiliation && `·${color.choice.affiliation.name} 소속`}에서 랭커가 {FULL_SAMPLE}경기를 채워 쓴 카드 중 {by.me !== null ? `${by.label}이 ${metricValue(by, by.me)}보다 높은 ` : ""}카드를 아직 찾지 못했어요.</p>
                  ) : (
                    <SwapCandidates
                      player={{ spid: c.spId, grade: c.grade, name: nm, stats: cards.get(c.spId)?.ability?.stats ?? null, ovr1: ovr1(cards.get(c.spId), posName(c.position)), teamColors: cards.get(c.spId)?.teamColors ?? null }}
                      pos={ovrPos(posName(c.position))}
                      choice={color.choice}
                      colorRow={color.row}
                      cards={list.map((x) => {
                        const card = cards.get(x.spid);
                        return {
                          spid: x.spid, name: card?.name ?? `선수 ${x.spid}`, stats: card?.ability?.stats ?? null, ovr1: ovr1(card, posName(x.position)), pay: card?.ability?.pay ?? null,
                          teamColors: card?.teamColors ?? null, season: card ? { name: card.className, img: card.classImg } : undefined,
                          note: `${by.label} ${metricValue(by, x.value)} (랭커 ${x.matchCount}경기 평균${by.me !== null ? `, ${nm} ${metricValue(by, by.me)}·${by.games}경기` : ""})`,
                        };
                      })}
                      lineup={lineup.map(({ spId, position, grade }) => ({ spId, position, grade }))}
                      formation={formation}
                      positionNames={Object.fromEntries(positionNames)}
                    />
                  )}

                  <h3 className="mt-5 font-bold">교체 말고 해 볼 것</h3>
                  <ul className="mt-2 list-disc pl-5 space-y-1">{alternatives(c, posName).map((a) => <li key={a}>{a}</li>)}</ul>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div className="px-5 py-4 border-t border-rule text-mute space-y-1">
        {held.length > 0 && <p>판단 보류: {held.map((c) => `${name(c.spId)}(선발 ${c.games}경기)`).join(", ")}. 선발 {MIN_PLAYER_GAMES}경기보다 적어 아직 판단하지 않았어요.</p>}
        <p>랭커 사용률은 Open API에 없어서 랭커가 {FULL_SAMPLE}경기를 채워 쓴 카드를 후보로 봐요. 적용 소속 팀컬러가 있으면 그 소속 카드만 후보로 봐요(단일팀·단일국가는 클럽·국가가 달라도 같은 이름이라 세지 않아요). 실제 OVR은 데이터센터 계산과 같은 방식(1강 능력치 + 강화 + 적응도 + 소속·특성·강화 팀컬러)이에요. 기준·처방은 비공식이에요.</p>
      </div>
    </section>
  );
}

const ovr1 = (card: SquadCard | undefined, posName: string) => { const at = ovrPos(posName); return (at && card?.ability?.positionOvr[at]) ?? null; };


const fmt = (m: Metric, v: number) => (m.unit === "%" ? `${v}%` : `${v}개`);

function Bars({ m, bad = false, note }: { m: Metric; bad?: boolean; note: string }) {
  // %는 그대로, 개수는 둘 중 큰 값을 100으로 놓는다.
  const scale = m.unit === "%" ? 100 : Math.max(m.me, m.base);
  const w = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;
  return (
    <div>
      <dt className="font-bold">{m.label}{!m.higherBetter && <span className="text-mute font-normal"> (낮을수록 좋아요)</span>}</dt>
      <dd className="mt-1 grid grid-cols-[52px_1fr_64px] items-center gap-x-3 gap-y-1">
        <span className="font-bold">나</span><span className={`rc-bar ${bad ? "bad" : "me"}`}><i style={{ width: w(m.me) }} /></span><span className={`num text-right font-bold ${bad ? "text-warn" : "text-amber"}`}>{fmt(m, m.me)}</span>
        <span className="text-mute">{m.basis}</span><span className="rc-bar"><i style={{ width: w(m.base) }} /></span><span className="num text-right text-mute">{fmt(m, m.base)}</span>
      </dd>
      <dd className="mt-1 text-mute">{note}</dd>
    </div>
  );
}

function Groups({ rows }: { rows: { key: string; total: number; win: number; draw: number; lose: number; winRate: number | null }[] }) {
  if (rows.length === 0) return <p className="mt-3 text-mute">경기 기록이 없어요.</p>;
  const ok = rows.filter((r) => r.total >= 5);
  const best = ok.length > 0 ? Math.max(...ok.map((r) => r.winRate ?? 0)) : null;
  return (
    <ul className="mt-3 space-y-3">
      {rows.map((r) => {
        const few = r.total < 5;
        return (
          <li key={r.key} className={few ? "opacity-60" : ""}>
            <div className="flex justify-between gap-3">
              <span className="font-semibold">{r.key} <span className="num text-mute">({r.total}판, {r.win}승 {r.draw}무 {r.lose}패)</span></span>
              <span className={`num font-bold ${!few && r.winRate === best ? "text-amber" : ""}`}>{r.winRate}%</span>
            </div>
            <span className={`rc-bar mt-1 ${!few && r.winRate === best ? "me" : ""}`}><i style={{ width: `${r.winRate ?? 0}%` }} /></span>
            {few && <p className="text-mute">경기가 적어 참고만 하세요.</p>}
          </li>
        );
      })}
    </ul>
  );
}
