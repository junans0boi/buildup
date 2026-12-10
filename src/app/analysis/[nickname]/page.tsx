import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Term } from "@/components/Term";
import { createPool } from "@/db/pool";
import { concededPatterns, concededTip } from "@/lib/analysis/conceded";
import { controllerLabel, diagnose, formationOf, GAP, groupBy, MIN_CONCEDED, MIN_GAMES, MIN_RANKER_APPEARANCES, MIN_SAMPLE, rankerKey, rankerMetrics, strengthText, teamMetrics, weaknessText, type Metric, type RankerMap } from "@/lib/analysis/diagnose";
import { DailyLimitError } from "@/lib/nexon/client";
import type { RankerStats } from "@/lib/nexon/ranker";
import { MATCH_COUNTS, NicknameNotFoundError, createRecordApi } from "@/lib/nexon/record";
import { nexon } from "@/lib/nexon/server";
import { MATCH_TYPES, pickSides, playerStats, summarize, type Played } from "@/lib/record/stats";
import { LOAD_NOTE, LookupHelp, loadSeconds } from "../../record/LookupHelp";
import { PlayerTable } from "../../record/PlayerTable";
import { SearchForm } from "../../record/SearchForm";
import { WinRateCalc } from "../WinRateCalc";

export const metadata: Metadata = { title: "플레이 분석 - 빌드업" };

const OFFICIAL = 50;
// 공식경기는 전적 화면과 같은 20·50·100판(캐시 공유). 다른 종류는 성적 표만 그려서 10판으로 호출을 아낀다.
const OTHER_COUNT = 10;

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

async function load(nickname: string, count: number) {
  const pool = createPool();
  try {
    const api = createRecordApi(nexon(), pool);
    const ouid = await api.findOuid(nickname);
    const profile = await api.profile(ouid);
    const byType = await Promise.all(
      MATCH_TYPES.map(async (t) => {
        const ids = t.id === OFFICIAL ? await api.recentMatchIds(ouid, t.id, count) : await api.matchIds(ouid, t.id, OTHER_COUNT);
        const details = await Promise.all(ids.map((id) => api.matchDetail(id)));
        const played = details.flatMap((m) => pickSides(m, ouid) ?? []);
        return { ...t, played, skipped: ids.length - played.length };
      }),
    );
    const { played: official, skipped } = byType.find((t) => t.id === OFFICIAL)!;
    const spIds = [...new Set(official.flatMap((p) => p.me.players.map((x) => x.spId)))];
    const rk = await pool.query("select spid, position, stats, create_date from ranker_stat where match_type = $1 and match_count > 0 and spid = any($2::int[])", [OFFICIAL, spIds]);
    const ranker: RankerMap = new Map(rk.rows.map((r) => [rankerKey(r.spid as number, r.position as number), r.stats as RankerStats]));
    const [playerRows, posRows] = await Promise.all([
      pool.query("select spid, name from meta_player where spid = any($1::int[])", [spIds]),
      pool.query("select id, name from meta_position"),
    ]);
    return {
      profile,
      byType,
      official,
      skipped,
      ranker,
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
    <main>
      <Suspense fallback={<Shell nickname="" note={`경기 기록을 모으는 중이에요. 공식경기 말고도 경기 종류마다 ${OTHER_COUNT}판씩 더 봐요. ${LOAD_NOTE}`} />}>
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
  const self = `/analysis/${encodeURIComponent(nickname)}?n=${count}`;
  let data: Loaded;
  try {
    data = await load(nickname, count);
  } catch (e) {
    if (e instanceof NicknameNotFoundError) return <Shell nickname={nickname} note="닉네임을 찾을 수 없어요. 위 칸에서 고쳐 다시 검색해 주세요." help={{ notFound: true, retryHref: self }} />;
    if (e instanceof DailyLimitError) return <Shell nickname={nickname} note="오늘 조회할 수 있는 횟수를 모두 썼어요. 내일 다시 이용해 주세요." help={{ notFound: false, retryHref: self }} />;
    console.error("플레이 분석 실패", e);
    return <Shell nickname={nickname} note="기록을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요." help={{ notFound: false, retryHref: self }} />;
  }
  return <Analysis nickname={nickname} count={count} data={data} />;
}

function Shell({ nickname, note, help }: { nickname: string; note: string; help?: { notFound: boolean; retryHref: string } }) {
  return (
    <section className="band band-cut">
      <div className="max-w-page mx-auto px-5 pt-10 pb-20">
        <SearchForm defaultValue={nickname} base="/analysis" button="분석하기" />
        <p className="mt-8 text-lg font-bold" role="status">{note}</p>
        {help && <LookupHelp {...help} />}
      </div>
    </section>
  );
}

function Analysis({ nickname, count, data }: { nickname: string; count: number; data: Loaded }) {
  const { profile, byType, official, skipped, ranker, playerNames, positionNames } = data;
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
    ? `끝까지 한 공식경기가 ${sum.realCount}판이라 진단하기엔 적어요. ${MIN_GAMES}판 이상 쌓이면 다시 와 주세요.`
    : weak.length === 0
      ? "비교한 지표에서 뚜렷한 약점이 보이지 않아요. 아래 성적표로 경기 종류별 흐름을 확인해 보세요."
      : `'${weak[0].label}'부터 고쳐 보세요. 기준보다 아쉬운 점 ${weak.length}개와 좋은 점 ${strong.length}개를 찾았어요.`;

  return (
    <>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-10 pb-16">
          <SearchForm defaultValue={nickname} base="/analysis" button="분석하기" />
          <h1 className="mt-8 text-[30px] sm:text-[44px] leading-tight font-black tracking-tight break-all">{profile.nickname}의 플레이 분석</h1>
          <div className="mt-6 border-l-4 border-lime bg-white/5 px-5 py-4 max-w-2xl">
            <p className="text-lg font-bold">{headline}</p>
          </div>
          <ol className="steps mt-6 max-w-2xl max-sm:flex-col" aria-label="지금 할 일">
            <li className="done">1. 닉네임 넣기</li>
            <li aria-current="step">2. 약점 확인</li>
            <li>3. 처방대로 해 보기</li>
            <li>4. 승률 계산해 보기</li>
          </ol>
          <p className="mt-6 flex flex-wrap gap-3">
            <Link href={`/record/${nick}`} className="btn-ghost text-white">경기별 전적</Link>
            <Link href={`/analysis/${nick}/history`} className="btn-ghost text-white">스쿼드 히스토리</Link>
          </p>
        </div>
      </section>

      <div className="max-w-page mx-auto px-5 pt-8 pb-16 space-y-10">
        <p className="text-[15px] text-muted">
          최근 <Term name="공식경기" /> <span className="num">{sum.total}</span>판 중 끝까지 한 <span className="num">{sum.realCount}</span>판을 봤어요{skipped > 0 && `(상대 기록이 없거나 같은 계정끼리 붙은 ${skipped}판은 뺐어요)`}. 기준은 두 가지예요. 하나는 <b>같은 경기에서 만난 상대들</b>의 합계(비슷한 실력끼리 붙으니까요), 다른 하나는 <b>같은 선수를 같은 포지션에 쓴 <Term name="랭커" /></b>의 경기당 평균이에요.
          {" "}내 선수 출전 <span className="num">{rk.appearances}</span>번 중 <span className="num">{rk.covered}</span>번에 랭커 기록이 있었어요{rk.covered < MIN_RANKER_APPEARANCES ? `. ${MIN_RANKER_APPEARANCES}번보다 적어 랭커 비교는 뺐어요.` : "."}
        </p>
        {more.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {more.map((n) => (
              <Link key={n} href={`/analysis/${nick}?n=${n}`} className="btn-ghost">공식경기 {n}판으로 보기</Link>
            ))}
            <p className="text-[15px] text-muted">판이 많을수록 우연이 줄어요. 처음 여는 판은 한 판씩 불러와서 {more.map((n) => `${n}판은 최대 약 ${loadSeconds(n)}초`).join(", ")} 걸려요.</p>
          </div>
        )}

        {enough && (
          <>
            <section className="panel p-6" aria-labelledby="d-h">
              <h2 id="d-h" className="panel-head text-xl">장점과 단점</h2>
              <p className="mt-1 text-[15px] text-muted">기준보다 {GAP * 100}% 넘게 좋은 것은 장점, 기준보다 나쁜 것은 차이가 큰 순서로 3개까지 보여 드려요. 표본이 적은 지표는 판단하지 않았어요.</p>
              <div className="mt-5 grid md:grid-cols-2 gap-x-10 gap-y-6">
                <div>
                  <h3 className="font-bold text-lime-ink">잘하는 점</h3>
                  {strong.length === 0 ? <p className="mt-3 text-muted">기준보다 뚜렷하게 좋은 지표는 없었어요.</p> : <dl className="mt-3 space-y-4">{strong.map((m) => <Bars key={m.key} m={m} note={strengthText(m)} />)}</dl>}
                </div>
                <div>
                  <h3 className="font-bold text-warn">아쉬운 점</h3>
                  {weak.length === 0 ? <p className="mt-3 text-muted">기준보다 뚜렷하게 나쁜 지표는 없었어요.</p> : <dl className="mt-3 space-y-4">{weak.map((m) => <Bars key={m.key} m={m} bad note={weaknessText(m).evidence} />)}</dl>}
                </div>
              </div>
              <details className="mt-6 text-[15px]">
                <summary className="cursor-pointer font-bold">비교한 지표 모두 보기 ({team.length + rk.metrics.length}개)</summary>
                <table className="mt-3 w-full text-left">
                  <thead className="text-muted"><tr><th className="py-1 font-semibold">지표</th><th className="font-semibold">나</th><th className="font-semibold">기준</th><th className="font-semibold">표본</th></tr></thead>
                  <tbody>
                    {[...team, ...rk.metrics].map((m) => (
                      <tr key={m.key} className="border-t border-line">
                        <td className="py-1.5">{m.label} <span className="text-muted">({m.basis === "랭커" ? "랭커" : "상대"}{m.higherBetter ? "" : ", 낮을수록 좋음"})</span></td>
                        <td className="num">{fmt(m, m.me)}</td>
                        <td className="num">{fmt(m, m.base)}</td>
                        <td className="num text-muted">{m.sample}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </section>

            {weak.length > 0 && (
              <section className="panel" aria-labelledby="w-h">
                <div className="px-6 pt-5">
                  <h2 id="w-h" className="panel-head text-xl">약점 {weak.length}개와 고치는 방법</h2>
                  <p className="mt-1 text-[15px] text-muted">기준과 차이가 큰 순서예요. 이 차이가 승패에 얼마나 영향을 줬는지는 계산하지 않았어요.</p>
                </div>
                <ol className="mt-4 divide-y divide-line border-t border-line">
                  {weak.map((m, i) => {
                    const t = weaknessText(m);
                    return (
                      <li key={m.key} className="px-6 py-6 grid md:grid-cols-[52px_1fr_1fr] gap-x-6 gap-y-3">
                        <span className="skew w-12 h-12 grid place-items-center bg-warn text-white num text-2xl font-bold" aria-label={`${i + 1}순위`}>{i + 1}</span>
                        <div>
                          <p className="text-lg font-black">{t.headline}</p>
                          {m.mild && <p className="text-[15px] text-muted">기준과 차이가 {GAP * 100}%보다 작아 우연일 수 있어요.</p>}
                          <p className="text-muted">{t.evidence}</p>
                        </div>
                        <div className="tipbox self-start">
                          <p className="font-bold">이렇게 해 보세요</p>
                          <p className="mt-1 text-[15px]">{t.tip}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <div className="px-6 py-4 border-t border-line">
                  <p className="font-bold">목표</p>
                  <p className="text-[15px]">다음 10판 목표는 &lsquo;{weak[0].label}&rsquo; <span className="num">{fmt(weak[0], weak[0].base)}</span>예요. 비교 기준의 값이에요.</p>
                  <p className="mt-1 text-[15px] text-muted">처방은 일반적인 조작 요령이에요. 효과를 검증한 값이 아니에요(비공식).</p>
                </div>
              </section>
            )}
          </>
        )}

        <section className="panel p-6" aria-labelledby="g-h">
          <h2 id="g-h" className="panel-head text-xl">먼저 막아야 할 실점{conceded.top.length > 0 && ` ${conceded.top.length}가지`}</h2>
          <p className="mt-1 text-[15px] text-muted">끝까지 한 공식경기에서 먹은 골 <span className="num">{conceded.total}</span>골을 시간대(15분), 슛 유형, 위치로 묶었어요. 각 묶음에서 가장 많은 것을 골 수 순서로 보여 드려요.</p>
          {conceded.top.length === 0 ? (
            <p className="mt-4 text-muted">먹은 골이 {MIN_CONCEDED}골보다 적어 묶어 보기엔 적어요.</p>
          ) : (
            <>
              <ol className="mt-4 divide-y divide-line border-y border-line">
                {conceded.top.map((g, i) => (
                  <li key={g.dim} className="py-4 grid md:grid-cols-[52px_1fr_1fr] gap-x-6 gap-y-2">
                    <span className="skew w-12 h-12 grid place-items-center bg-warn text-white num text-2xl font-bold" aria-label={`${i + 1}순위`}>{i + 1}</span>
                    <div>
                      <p className="text-lg font-black">{g.dim}: {g.key}</p>
                      <p className="text-muted">먹은 골 {conceded.total}골 중 <span className="num">{g.count}</span>골(<span className="num">{g.share}%</span>)이에요.</p>
                    </div>
                    <div className="tipbox self-start"><p className="text-[15px]">{concededTip(g)}</p></div>
                  </li>
                ))}
              </ol>
              <details className="mt-4 text-[15px]">
                <summary className="cursor-pointer font-bold">묶음별 실점 모두 보기</summary>
                <dl className="mt-3 grid md:grid-cols-3 gap-6">
                  {([["시간대", conceded.byTime], ["유형", conceded.byType], ["위치", conceded.byZone]] as const).map(([dim, rows]) => (
                    <div key={dim}>
                      <dt className="font-bold">{dim}</dt>
                      {rows.map((r) => <dd key={r.key} className="flex justify-between"><span>{r.key}</span><span className="num">{r.count}골 ({r.share}%)</span></dd>)}
                    </div>
                  ))}
                </dl>
                <p className="mt-2 text-muted">시간은 경기 기록의 시간값을 분으로 바꾼 추정이고, 위치의 &ldquo;정면&rdquo;은 골 에어리어 폭 안쪽이에요(비공식). 15분 묶음은 6개라 고르게 먹으면 한 묶음이 17% 안팎이에요.</p>
              </details>
            </>
          )}
        </section>

        <section className="panel p-6" aria-labelledby="p-h">
          <h2 id="p-h" className="panel-head text-xl">내 선수별 성적표</h2>
          <p className="mt-1 text-[15px] text-muted">끝까지 한 공식경기 <span className="num">{sum.realCount}</span>판에서 뛴 선수예요. 교체로 들어와 뛴 경기도 출전에 넣었고, 출전 3판 미만은 흐리게 보여요. 이름을 누르면 선수 정보로 가요.</p>
          <PlayerTable rows={playerStats(official)} name={(id) => playerNames.get(id) ?? `선수 ${id}`} positionNames={positionNames} />
        </section>

        <section className="panel p-6" aria-labelledby="s-h">
          <h2 id="s-h" className="panel-head text-xl">전술과 상대별 성적</h2>
          <p className="mt-1 text-[15px] text-muted">
            <Term name="포메이션" />은 경기 기록에 따로 없어서, 선발 선수 포지션으로 수비·수비형 미드·미드·공격형 미드·공격 인원을 세어 추정했어요(비공식). 경기 중 바꾼 전술은 마지막 배치로 잡혀요.
          </p>
          <div className="mt-5 grid md:grid-cols-2 gap-x-10 gap-y-8">
            <div>
              <h3 className="font-bold">내 포메이션별 승률 (공식경기)</h3>
              <Groups rows={groupBy(official, (p: Played) => formationOf(p.me.players) ?? "알 수 없음(몰수 등)")} />
            </div>
            <div>
              <h3 className="font-bold">상대 포메이션별 승률 (공식경기)</h3>
              <Groups rows={groupBy(official, (p: Played) => formationOf(p.opp.players) ?? "알 수 없음(몰수 등)")} />
            </div>
            <div>
              <h3 className="font-bold">상대 컨트롤러별 승률 (공식경기)</h3>
              <Groups rows={groupBy(official, (p: Played) => (p.opp.endType === 2 ? "상대가 나간 경기(몰수)" : controllerLabel(p.opp.controller)))} />
            </div>
            <div>
              <h3 className="font-bold">경기 종류별 승률</h3>
              <Groups rows={byType.filter((t) => t.played.length > 0).map((t) => ({ key: t.label, ...summarize(t.played) }))} />
              <p className="mt-2 text-[15px] text-muted">공식경기는 최근 {count}판, 나머지는 최근 {OTHER_COUNT}판까지 봤어요.</p>
            </div>
          </div>
          <p className="mt-4 text-[15px] text-muted">괄호는 경기 수예요. 5판보다 적으면 우연이 클 수 있어서 흐리게 보여 드려요. 비긴 경기도 판 수에 넣었어요.</p>
        </section>

        <section className="panel p-6" aria-labelledby="c-h">
          <h2 id="c-h" className="panel-head text-xl">승률 계산기</h2>
          <p className="mt-1 text-[15px] text-muted">목표 승률까지 몇 판을 더 해야 하는지 계산해요. 처음 값은 최근 공식경기 기록이에요. 비긴 경기는 이기지 못한 판으로 세요.</p>
          <WinRateCalc wins={sum.win} games={Math.max(sum.total, 1)} />
          <p className="mt-2 text-[15px] text-muted">앞으로 예상 승률은 약점을 고친 뒤의 기대치예요. 목표보다 높게 넣어야 닿을 수 있어요.</p>
        </section>

        <section className="text-[15px] text-muted" aria-labelledby="u-h">
          <h2 id="u-h" className="font-bold text-ink">비공식 기준</h2>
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
    </>
  );
}

const fmt = (m: Metric, v: number) => (m.unit === "%" ? `${v}%` : `${v}개`);

function Bars({ m, bad = false, note }: { m: Metric; bad?: boolean; note: string }) {
  // %는 그대로, 개수는 둘 중 큰 값을 100으로 놓는다.
  const scale = m.unit === "%" ? 100 : Math.max(m.me, m.base);
  const w = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;
  return (
    <div>
      <dt className="font-bold">{m.label}{!m.higherBetter && <span className="text-muted font-normal"> (낮을수록 좋아요)</span>}</dt>
      <dd className="mt-1 grid grid-cols-[52px_1fr_64px] items-center gap-x-3 gap-y-1 text-[15px]">
        <span className="font-bold">나</span><span className={`bar ${bad ? "mine" : ""}`}><i style={{ width: w(m.me) }} /></span><span className={`num text-right font-bold ${bad ? "text-warn" : "text-lime-ink"}`}>{fmt(m, m.me)}</span>
        <span className="text-muted">{m.basis}</span><span className="bar"><i style={{ width: w(m.base) }} /></span><span className="num text-right text-muted">{fmt(m, m.base)}</span>
      </dd>
      <dd className="mt-1 text-[15px] text-muted">{note}</dd>
    </div>
  );
}

function Groups({ rows }: { rows: { key: string; total: number; win: number; draw: number; lose: number; winRate: number | null }[] }) {
  if (rows.length === 0) return <p className="mt-3 text-muted">경기 기록이 없어요.</p>;
  const ok = rows.filter((r) => r.total >= 5);
  const best = ok.length > 0 ? Math.max(...ok.map((r) => r.winRate ?? 0)) : null;
  return (
    <ul className="mt-3 space-y-3">
      {rows.map((r) => {
        const few = r.total < 5;
        return (
          <li key={r.key} className={few ? "opacity-60" : ""}>
            <div className="flex justify-between gap-3">
              <span className="font-semibold">{r.key} <span className="num text-[15px] text-muted">({r.total}판, {r.win}승 {r.draw}무 {r.lose}패)</span></span>
              <span className={`num font-bold ${!few && r.winRate === best ? "text-lime-ink" : ""}`}>{r.winRate}%</span>
            </div>
            <span className="bar block mt-1"><i style={{ width: `${r.winRate ?? 0}%` }} /></span>
            {few && <p className="text-[15px] text-muted">경기가 적어 참고만 하세요.</p>}
          </li>
        );
      })}
    </ul>
  );
}
