import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Term } from "@/components/Term";
import { createPool } from "@/db/pool";
import { DailyLimitError } from "@/lib/nexon/client";
import { squadHistory } from "@/lib/analysis/history";
import { MATCH_COUNTS, NicknameNotFoundError, createRecordApi, type PassStat } from "@/lib/nexon/record";
import { nexon } from "@/lib/nexon/server";
import { gradeTone } from "@/lib/enhance/model";
import { MATCH_TYPES, formatAchieved, formatMatchDate, goalMinute, goalTypes, mainController, passRate, pickSides, playerStats, SHOT, summarize, summarizeShots, timelineEnd, type Played } from "@/lib/record/stats";
import { LOAD_NOTE, LookupHelp, loadSeconds } from "../LookupHelp";
import { Pitch } from "../Pitch";
import { PlayerTable } from "../PlayerTable";
import { SearchForm } from "../SearchForm";
import { ShotMap } from "../ShotMap";

export const metadata: Metadata = { title: "전적 - 빌드업" };

const TYPES = MATCH_TYPES;

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

async function load(nickname: string, type: number, count: number) {
  const pool = createPool();
  try {
    const api = createRecordApi(nexon(), pool);
    const ouid = await api.findOuid(nickname);
    const [profile, divisions, ids] = await Promise.all([api.profile(ouid), api.maxDivisions(ouid), api.recentMatchIds(ouid, type, count)]);
    const details = await Promise.all(ids.map((id) => api.matchDetail(id)));
    const played = details.flatMap((m) => pickSides(m, ouid) ?? []);

    // 화면에 쓰는 이름(등급, 선수, 포지션)은 메타 테이블에서 한 번에 읽는다.
    const topPlayers = new Map(played.map((p) => [p.match.id, [...p.me.players].filter((x) => x.rating > 0).sort((a, b) => b.rating - a.rating).slice(0, 3)]));
    const spIds = [...new Set(played.flatMap((p) => p.me.players.map((x) => x.spId)))];
    const [divRows, playerRows, posRows] = await Promise.all([
      pool.query("select id, name from meta_division"),
      pool.query("select spid, name from meta_player where spid = any($1::int[])", [spIds]),
      pool.query("select id, name from meta_position"),
    ]);
    return {
      skipped: ids.length - played.length,
      profile,
      divisions,
      played,
      topPlayers,
      divisionNames: new Map<number, string>(divRows.rows.map((r) => [r.id, r.name])),
      playerNames: new Map<number, string>(playerRows.rows.map((r) => [r.spid, r.name])),
      positionNames: new Map<number, string>(posRows.rows.map((r) => [r.id, r.name])),
    };
  } finally {
    await pool.end();
  }
}
type Loaded = Awaited<ReturnType<typeof load>>;

export default function RecordResultPage({ params, searchParams }: PageProps<"/record/[nickname]">) {
  return (
    <main>
      <Suspense fallback={<Shell nickname="" note={`기록을 불러오는 중이에요. ${LOAD_NOTE}`} />}>
        <Result params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Result({ params, searchParams }: Pick<PageProps<"/record/[nickname]">, "params" | "searchParams">) {
  await connection(); // 요청 때마다 Open API·DB를 쓴다
  const nickname = decode((await params).nickname);
  const sp = await searchParams;
  const rawType = Number(sp.type);
  const type = TYPES.some((t) => t.id === rawType) ? rawType : 50;
  const count = MATCH_COUNTS.find((n) => n === Number(sp.n)) ?? MATCH_COUNTS[0];
  const self = `/record/${encodeURIComponent(nickname)}?type=${type}&n=${count}`;

  let data: Loaded;
  try {
    data = await load(nickname, type, count);
  } catch (e) {
    if (e instanceof NicknameNotFoundError) return <Shell nickname={nickname} note="닉네임을 찾을 수 없어요. 위 칸에서 고쳐 다시 검색해 주세요." help={{ notFound: true, retryHref: self }} />;
    if (e instanceof DailyLimitError) return <Shell nickname={nickname} note="오늘 조회할 수 있는 횟수를 모두 썼어요. 내일 다시 이용해 주세요." help={{ notFound: false, retryHref: self }} />;
    console.error("전적 조회 실패", e);
    return <Shell nickname={nickname} note="기록을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요." help={{ notFound: false, retryHref: self }} />;
  }
  return <Record nickname={nickname} type={type} count={count} data={data} />;
}

/** 검색창과 안내 문구만 있는 띠. 불러오는 중이거나 실패했을 때 쓴다. */
function Shell({ nickname, note, help }: { nickname: string; note: string; help?: { notFound: boolean; retryHref: string } }) {
  return (
    <section className="band band-cut">
      <div className="max-w-page mx-auto px-5 pt-10 pb-20">
        <SearchForm defaultValue={nickname} />
        <p className="mt-8 text-lg font-bold" role="status">{note}</p>
        {help && <LookupHelp {...help} />}
      </div>
    </section>
  );
}

function Shield() {
  return (
    <svg className="shrink-0" width="52" height="58" viewBox="0 0 52 58" aria-hidden="true">
      <path d="M26 2 L49 12 V32 C49 45 38 53 26 56 C14 53 3 45 3 32 V12 Z" fill="var(--navy)" stroke="var(--lime)" strokeWidth="3" />
      <path d="M14 22 L26 16 L38 22" fill="none" stroke="var(--lime)" strokeWidth="3" />
    </svg>
  );
}

const RES_CLASS = { 승: "w", 무: "d", 패: "l" } as const;
// 포지션 번호 → 색 계열. 0 GK, 1~8 수비, 9~19 미드, 20~27 공격.
const posClass = (p: number) => (p === 0 ? "gk" : p <= 8 ? "df" : p <= 19 ? "mf" : "fw");

function Record({ nickname, type, count, data }: { nickname: string; type: number; count: number; data: Loaded }) {
  const { skipped, profile, divisions, played, divisionNames, topPlayers, playerNames, positionNames } = data;
  const sum = summarize(played);
  const shots = summarizeShots(played);
  const controller = mainController(played);
  const maxDiv = (t: number) => divisions.find((d) => d.matchType === t);
  const nick = encodeURIComponent(nickname);
  const name = (spId: number) => playerNames.get(spId) ?? `선수 ${spId}`;
  const now = squadHistory(played)[0];
  // 받은 판 수가 요청보다 적으면 더 오래된 경기가 없다.
  const more = played.length + skipped < count ? [] : MATCH_COUNTS.filter((n) => n > count);

  return (
    <>
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-10 pb-20">
          <SearchForm defaultValue={nickname} />

          <div className="mt-10 grid lg:grid-cols-[1fr_auto] gap-8 items-end">
            <div>
              <h1 className="text-[36px] sm:text-[52px] leading-[1.1] font-black tracking-tight break-all">{profile.nickname}</h1>
              <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-white/75">
                <span><Term name="구단주 레벨" /> <span className="num text-xl font-bold text-white">{profile.level}</span></span>
                {controller && <span>최근 경기는 대부분 {controller === "pad" ? "패드" : "키보드"}로 했어요</span>}
              </p>
              <p className="mt-5 flex flex-wrap gap-3">
                <Link href={`/analysis/${nick}`} className="btn-go">약점 진단 보기</Link>
                <Link href={`/analysis/${nick}/history?type=${type}`} className="btn-ghost text-white">스쿼드 히스토리</Link>
              </p>
            </div>
            <ul className="grid sm:grid-cols-2 gap-3" aria-label="역대 최고 등급">
              {[{ t: 50, label: <><Term name="공식경기" /> 역대 최고 <Term name="등급" /></> }, { t: 52, label: <><Term name="감독모드" /> 역대 최고 <Term name="등급" /></> }].map(({ t, label }) => {
                const m = maxDiv(t);
                return (
                  <li key={t} className="skew bg-navy-2 pl-6 pr-8 py-4 flex items-center gap-4 min-w-0">
                    <Shield />
                    <div>
                      <p className="text-[15px] text-white/65">{label}</p>
                      <p className="text-xl font-black">{m ? (divisionNames.get(m.division) ?? `등급 ${m.division}`) : "기록 없음"}</p>
                      {m && <p className="num text-[15px] text-white/60">{formatAchieved(m.achievementDate)}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-8 flex flex-wrap" role="navigation" aria-label="경기 종류">
            {TYPES.map((t) => (
              <Link key={t.id} href={`/record/${nick}?type=${t.id}`} className="type-tab" aria-current={t.id === type ? "page" : undefined}>
                {t.label}
              </Link>
            ))}
          </div>
          <p className="mt-3 text-[15px] text-white/60">게임 기록은 2시간 늦게 반영돼요. 방금 끝난 경기는 아직 안 보일 수 있어요.</p>
        </div>
      </section>

      {played.length === 0 ? (
        <section className="max-w-page mx-auto px-5 -mt-8 relative pb-16">
          <p className="panel p-6 text-lg font-bold" role="status">이 종류의 경기 기록이 없어요. 위에서 다른 경기 종류를 눌러 보세요.</p>
        </section>
      ) : (
        <>
          <section className="max-w-page mx-auto px-5 -mt-8 relative" aria-labelledby="sum-h">
            <div className="panel overflow-hidden shadow-[0_8px_24px_rgba(14,26,43,.08)]">
              <div className="bg-navy text-white px-5 py-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <h2 id="sum-h" className="font-black text-lg">최근 {TYPES.find((t) => t.id === type)?.label} <span className="num">{sum.total}</span>판</h2>
                <ol className="flex flex-wrap gap-1" aria-label={`최근 ${sum.total}판 결과, 왼쪽이 가장 최근`}>
                  {played.map((p) => (
                    <li key={p.match.id} className={`res-sq ${RES_CLASS[p.me.result]}`}>{p.me.result}</li>
                  ))}
                </ol>
              </div>
              <dl className="grid grid-cols-2 lg:grid-cols-4 [&>div]:p-5">
                <div className="col-span-2 lg:col-span-1">
                  <dt className="text-[15px] font-bold text-muted">승, 무, 패</dt>
                  <dd className="mt-2 flex gap-2">
                    <span className="res w num">승 <b className="text-2xl">{sum.win}</b></span>
                    <span className="res d num">무 <b className="text-2xl">{sum.draw}</b></span>
                    <span className="res l num">패 <b className="text-2xl">{sum.lose}</b></span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[15px] font-bold text-muted">승률</dt>
                  <dd className="num text-[44px] leading-none font-bold mt-2">{sum.winRate}<span className="text-2xl">%</span></dd>
                  <dd className="mt-2 text-[15px] text-muted">비긴 경기도 빼지 않고 {sum.total}판으로 나눴어요.</dd>
                </div>
                <div>
                  <dt className="text-[15px] font-bold text-muted">한 경기 평균 넣은 골</dt>
                  <dd className="num text-[44px] leading-none font-bold mt-2">{sum.avgFor ?? "-"}</dd>
                </div>
                <div>
                  <dt className="text-[15px] font-bold text-muted">한 경기 평균 먹은 골</dt>
                  <dd className="num text-[44px] leading-none font-bold mt-2">{sum.avgAgainst ?? "-"}</dd>
                </div>
              </dl>
              <p className="px-5 pb-4 text-[15px] text-muted">
                <Term name="몰수승" />·<Term name="몰수패" /> 경기는 골 평균과 아래 슛 기록에서 뺐어요. 승패에는 넣었어요.
                {skipped > 0 && ` 상대 기록이 없는 ${skipped}판은 통째로 뺐어요.`}
              </p>
              {more.length > 0 && (
                <div className="px-5 pb-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4">
                  {more.map((n) => (
                    <Link key={n} href={`/record/${nick}?type=${type}&n=${n}`} className="btn-ghost">최근 {n}판 보기</Link>
                  ))}
                  <p className="text-[15px] text-muted">처음 여는 판이 많으면 한 판씩 차례로 불러와서 {more.map((n) => `${n}판은 최대 약 ${loadSeconds(n)}초`).join(", ")} 걸려요. 한 번 본 경기는 저장돼서 다음엔 바로 떠요.</p>
                </div>
              )}
            </div>
          </section>

          {now && (
            <section className="max-w-page mx-auto px-5 mt-10" aria-labelledby="now-h">
              <div className="panel p-6">
                <h2 id="now-h" className="panel-head text-xl">지금 쓰는 선발</h2>
                <p className="mt-1 mb-4 text-[15px] text-muted">
                  가장 최근 경기({formatMatchDate(now.to)})의 선발이에요. <Term name="포메이션" />은 선발 포지션으로 센 추정이에요(비공식): {now.formations[0]?.name}.{" "}
                  <Link href={`/analysis/${nick}/history?type=${type}`} className="underline underline-offset-4">언제 바꿨는지 보기</Link>
                </p>
                <div className="max-w-[640px]"><Pitch starters={now.starters} name={name} positionNames={positionNames} /></div>
              </div>
            </section>
          )}

          <section className="max-w-page mx-auto px-5 mt-10" aria-labelledby="pl-h">
            <div className="panel p-6">
              <h2 id="pl-h" className="panel-head text-xl">내 선수별 성적</h2>
              <p className="mt-1 text-[15px] text-muted">최근 {sum.realCount}판(몰수 제외)에서 뛴 선수예요. 교체로 들어와 뛴 경기도 출전에 넣었어요. 출전 3판 미만은 흐리게 보여요. 이름을 누르면 선수 정보로 가요.</p>
              <PlayerTable rows={playerStats(played)} name={name} positionNames={positionNames} />
            </div>
          </section>

          <section className="max-w-page mx-auto px-5 mt-10" aria-labelledby="shot-h">
            <div className="panel p-6">
              <h2 id="shot-h" className="panel-head text-xl">어디서 슛을 했나요</h2>
              <p className="mt-1 mb-4 text-[15px] text-muted">최근 {sum.realCount}판에서 내가 찬 슛이에요. 위쪽이 상대 골대예요.</p>
              <ShotMap shots={shots.shots} />
              <dl className="mt-8 grid md:grid-cols-3 gap-6 text-[15px]">
                <Rate label={<><Term name="페널티 박스" /> 안 슛의 골 비율</>} rate={shots.inRate} shots={shots.inShots} />
                <Rate label={<><Term name="페널티 박스" /> 밖 슛의 골 비율</>} rate={shots.outRate} shots={shots.outShots} />
                <div>
                  <dt className="font-bold">득점 유형</dt>
                  <dd className="mt-1 text-muted">
                    {goalTypes(shots.shots).length === 0
                      ? "넣은 골이 아직 없어요."
                      : goalTypes(shots.shots).map((g) => `${g.label} ${g.count}골`).join(", ")}
                  </dd>
                  <dd className="text-muted">헤더 골은 모두 <span className="num">{shots.headerGoals}</span>개예요.</dd>
                </div>
              </dl>
            </div>
          </section>

          <section className="max-w-page mx-auto px-5 mt-10 pb-16" aria-labelledby="match-h">
            <div className="panel">
              <div className="px-6 pt-5 pb-4">
                <h2 id="match-h" className="panel-head text-xl">최근 경기</h2>
                <p className="mt-1 text-[15px] text-muted">
                  줄을 누르면 그 경기의 자세한 기록이 열려요. <Term name="점유율" />과 <Term name="평점" />은 내 팀 기준이에요.
                </p>
              </div>
              <div className="hidden md:grid grid-cols-[56px_120px_1fr_90px_70px_32px] gap-x-4 px-6 py-2 bg-bg border-y border-line text-[15px] font-bold text-muted">
                <span>결과</span><span>점수</span><span>상대</span><span>점유율</span><span>평점</span><span></span>
              </div>
              {played.map((p, i) => (
                <MatchRow key={p.match.id} p={p} open={i === 0} top={topPlayers.get(p.match.id) ?? []} playerNames={playerNames} positionNames={positionNames} />
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}

function Rate({ label, rate, shots }: { label: React.ReactNode; rate: number | null; shots: number }) {
  return (
    <div>
      <dt className="font-bold">{label} <span className="num">{rate === null ? "-" : `${rate}%`}</span></dt>
      {rate !== null && (
        <dd className="mt-1 flex items-center gap-2 text-muted"><span className="bar flex-1"><i style={{ width: `${rate}%` }} /></span></dd>
      )}
      <dd className="text-muted">{shots === 0 ? "이 구역에서 찬 슛이 없어요." : <>슛 <span className="num">{shots}</span>개 중 골 비율이에요.</>}</dd>
    </div>
  );
}

const PASS_ROWS: { key: "short" | "long" | "through" | "lobbedThrough" | "drivenGround" | "bouncingLob"; label: string }[] = [
  { key: "short", label: "숏 패스" },
  { key: "long", label: "롱 패스" },
  { key: "through", label: "스루 패스" },
  { key: "lobbedThrough", label: "로빙 스루" },
  { key: "drivenGround", label: "드리븐 땅볼" },
  { key: "bouncingLob", label: "바운싱 롭" },
];

function MatchRow({ p, open, top, playerNames, positionNames }: { p: Played; open: boolean; top: Played["me"]["players"]; playerNames: Map<number, string>; positionNames: Map<number, string> }) {
  const { me, opp, match } = p;
  const forfeit = me.endType !== 0 || opp.endType !== 0;
  const goalsOf = (s: Played["me"]) => s.shots.filter((x) => x.result === SHOT.goal).map((x) => goalMinute(x.time));
  const mine = goalsOf(me);
  const theirs = goalsOf(opp);
  const end = timelineEnd([...mine, ...theirs]);
  const pos = (m: number) => `${Math.min(m / end, 1) * 100}%`;
  return (
    <details open={open} className="group border-b border-line last:border-b-0">
      <summary className="match-row">
        <span className={`res ${RES_CLASS[me.result]}`}>{me.result}</span>
        <span className="num text-3xl font-bold whitespace-nowrap">{me.goals} : {opp.goals}</span>
        <span className="min-w-0">
          <span className="block font-bold truncate">vs <Link href={`/record/${encodeURIComponent(opp.nickname)}`} className="underline-offset-4 hover:underline">{opp.nickname}</Link></span>
          <span className="block text-[15px] text-muted">
            <span className="num">{formatMatchDate(match.date)}</span>
            {forfeit && <span className="ml-2 font-bold">{me.endType === 1 ? <Term name="몰수승" /> : me.endType === 2 ? <Term name="몰수패" /> : opp.endType === 1 ? <Term name="몰수패" /> : <Term name="몰수승" />}</span>}
          </span>
          <span className="md:hidden block text-[15px] text-muted">점유율 <span className="num">{me.possession}%</span>, 평점 <span className="num">{me.rating.toFixed(1)}</span></span>
        </span>
        <span className="hidden md:block num text-lg">{me.possession}%</span>
        <span className="hidden md:block num text-lg">{me.rating.toFixed(1)}</span>
        <span className="chev" aria-hidden="true" />
      </summary>

      <div className="px-6 pb-8 pt-2 grid lg:grid-cols-2 gap-x-12 gap-y-8 bg-bg/60 border-t border-line">
        <div className="lg:col-span-2 pt-4">
          <h3 className="font-bold">골이 나온 시간</h3>
          <div className="relative mt-10 mb-14 h-2 bg-line" role="img" aria-label={`득점 타임라인. 내 골 ${mine.map((m) => `${m}분`).join(", ") || "없음"}. 상대 골 ${theirs.map((m) => `${m}분`).join(", ") || "없음"}.`}>
            <span className="absolute -top-2 h-6 border-l-2 border-muted/40" style={{ left: pos(45) }} aria-hidden="true" />
            {end > 90 && <span className="absolute -top-2 h-6 border-l-2 border-muted/40" style={{ left: pos(90) }} aria-hidden="true" />}
            <span className="absolute -bottom-12 left-0 text-[15px] text-muted num">0분</span>
            <span className="absolute -bottom-12 -translate-x-1/2 text-[15px] text-muted num" style={{ left: pos(45) }}>45분</span>
            {end > 90 && <span className="absolute -bottom-12 -translate-x-1/2 text-[15px] text-muted num" style={{ left: pos(90) }}>90분</span>}
            <span className="absolute -bottom-12 right-0 text-[15px] text-muted num">{end}분</span>
            {mine.map((m, i) => (
              <span key={`m${i}`}>
                <span className="absolute -top-8 -translate-x-1/2 text-[15px] font-bold num text-lime-ink" style={{ left: pos(m) }}>{m}&apos;</span>
                <span className="absolute -top-1 -translate-x-1/2 w-4 h-4 rounded-full bg-lime border-2 border-navy" style={{ left: pos(m) }} />
              </span>
            ))}
            {theirs.map((m, i) => (
              <span key={`t${i}`}>
                <span className="absolute -top-1 -translate-x-1/2 w-4 h-4 bg-navy" style={{ left: pos(m) }} />
                <span className="absolute top-4 -translate-x-1/2 text-[15px] font-bold num" style={{ left: pos(m) }}>{m}&apos;</span>
              </span>
            ))}
          </div>
          <p className="text-muted">위의 동그라미가 내 골, 아래 네모가 상대 골이에요. 시간은 비공식 추정이라 몇 분 어긋날 수 있어요.</p>
        </div>

        <div>
          <h3 className="font-bold">슛</h3>
          <p className="mt-2"><span className="num text-2xl font-bold">{me.shoot.total}</span> <span className="text-muted">개 중</span> <span className="num text-2xl font-bold">{me.shoot.effective}</span> <span className="text-muted">개가 <Term name="유효슛" /></span></p>
          <p className="text-muted">상대는 {opp.shoot.total}개 중 {opp.shoot.effective}개였어요.</p>

          <h3 className="mt-6 font-bold">수비</h3>
          <dl className="mt-2 grid grid-cols-2 gap-4">
            <div><dt className="text-muted">태클 성공</dt><dd className="num text-xl font-bold">{me.defence.tackleSuccess} / {me.defence.tackleTry}</dd></div>
            <div><dt className="text-muted">블록 성공</dt><dd className="num text-xl font-bold">{me.defence.blockSuccess} / {me.defence.blockTry}</dd></div>
          </dl>
        </div>

        <div>
          <h3 className="font-bold">패스 종류별 성공률</h3>
          <dl className="mt-2 grid grid-cols-[96px_1fr_80px] items-center gap-x-3 gap-y-2">
            {PASS_ROWS.map(({ key, label }) => {
              const s: PassStat = me.pass[key];
              const r = passRate(s);
              return (
                <PassLine key={key} label={key === "through" ? <Term name="스루 패스" /> : label} rate={r} tries={s.try} />
              );
            })}
          </dl>
          <p className="mt-2 text-[15px] text-muted">괄호 안은 시도 횟수예요.</p>
        </div>

        {top.length > 0 && (
          <div className="lg:col-span-2">
            <h3 className="font-bold">평점 높은 선수</h3>
            <ol className="mt-3 grid sm:grid-cols-3 gap-3">
              {top.map((pl) => {
                const posName = positionNames.get(pl.position) ?? "";
                return (
                  <li key={`${pl.spId}-${pl.position}`} className="panel p-3 min-w-0">
                    <p className="font-bold truncate"><Link href={`/player/${pl.spId}`} className="underline-offset-4 hover:underline">{playerNames.get(pl.spId) ?? `선수 ${pl.spId}`}</Link> <span className="num text-lime-ink">{pl.rating.toFixed(1)}</span></p>
                    <p className="mt-0.5 text-muted text-[15px]">
                      <span className={`pos ${posClass(pl.position)}`}>{posName}</span> <span className={`grade ${gradeTone(pl.grade)}`}>{pl.grade}강</span>{" "}
                      {[pl.goal > 0 && `${pl.goal}골`, pl.assist > 0 && `${pl.assist}도움`, pl.shoot > 0 && `슛 ${pl.shoot}개 중 ${pl.effectiveShoot}개 유효슛`].filter(Boolean).join(", ")}
                    </p>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>
    </details>
  );
}

function PassLine({ label, rate, tries }: { label: React.ReactNode; rate: number | null; tries: number }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className="bar"><i style={{ width: `${rate ?? 0}%` }} /></dd>
      <dd className="num text-right">{rate === null ? "-" : `${rate}%`} <span className="text-muted">({tries})</span></dd>
    </>
  );
}
