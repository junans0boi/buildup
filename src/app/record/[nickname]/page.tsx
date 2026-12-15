import type { Metadata } from "next";
import { colorIdsOf } from "@/lib/teamcolor/active";
import { colorRows } from "@/lib/teamcolor/queries";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { DivisionIcon } from "@/components/DivisionIcon";
import { Term } from "@/components/Term";
import { divisionName } from "@/lib/record/division";
import type { MaxDivision } from "@/lib/nexon/record";
import { createPool } from "@/db/pool";
import { DailyLimitError } from "@/lib/nexon/client";
import { squadHistory } from "@/lib/analysis/history";
import { squadCards } from "@/lib/squad/queries";
import { MATCH_COUNTS, NicknameNotFoundError, createRecordApi, type PassStat } from "@/lib/nexon/record";
import { nexon } from "@/lib/nexon/server";
import { gbClass } from "@/lib/player/ability";
import { MATCH_TYPES, formatAchieved, formatMatchDate, goalMinute, goalTypes, mainController, passRate, pickSides, playerStats, SHOT, summarize, summarizeShots, timelineEnd, type Played } from "@/lib/record/stats";
import { LOAD_NOTE, LookupHelp, loadSeconds } from "../LookupHelp";
import { LineupLinks, Pitch, posClass } from "../Pitch";
import { PlayerTable } from "../PlayerTable";
import { SearchForm } from "../SearchForm";
import { ShotMap } from "../ShotMap";
import { countShots, ShotKey, ShotPitch } from "../ShotPitch";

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

    // 화면에 쓰는 이름(선수, 포지션)은 메타 테이블에서 한 번에 읽는다.
    const topPlayers = new Map(played.map((p) => [p.match.id, [...p.me.players].filter((x) => x.rating > 0).sort((a, b) => b.rating - a.rating).slice(0, 3)]));
    const spIds = [...new Set(played.flatMap((p) => p.me.players.map((x) => x.spId)))];
    const [playerRows, posRows, nowCards] = await Promise.all([
      pool.query("select spid, name from meta_player where spid = any($1::int[])", [spIds]),
      pool.query("select id, name from meta_position"),
      // 지금 쓰는 선발 카드(시즌·급여·포지션 OVR). 경기장 그림에 쓴다.
      squadCards(squadHistory(played)[0]?.starters.map((s) => s.spId) ?? []),
    ]);
    return {
      skipped: ids.length - played.length,
      profile,
      divisions,
      played,
      topPlayers,
      nowCards,
      nowColors: await colorRows(colorIdsOf(nowCards.values())),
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
    <main className="max-w-page mx-auto px-5 pt-7 pb-14">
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

/** 검색창과 안내 문구만. 불러오는 중이거나 실패했을 때 쓴다. */
function Shell({ nickname, note, help }: { nickname: string; note: string; help?: { notFound: boolean; retryHref: string } }) {
  return (
    <>
      <SearchForm defaultValue={nickname} />
      <p className="mt-8 text-lg font-bold" role="status">{note}</p>
      {help && <LookupHelp {...help} />}
    </>
  );
}

const RES_CLASS = { 승: "rc-w", 무: "rc-d", 패: "rc-l" } as const;
// 요약의 "최근 흐름"에 보이는 판 수
const FORM_COUNT = 5;

function Record({ nickname, type, count, data }: { nickname: string; type: number; count: number; data: Loaded }) {
  const { skipped, profile, divisions, played, topPlayers, nowCards, nowColors, playerNames, positionNames } = data;
  const sum = summarize(played);
  const shots = summarizeShots(played);
  const controller = mainController(played);
  const maxDiv = (t: number) => divisions.find((d) => d.matchType === t);
  const divName = (t: number) => {
    const m = maxDiv(t);
    return m ? divisionName(m.division) : "기록 없음";
  };
  // 머리 띠·등급 정보는 지금 보는 모드(감독모드면 감독모드, 아니면 공식경기) 먼저
  const [mainT, subT] = type === 52 ? [52, 50] : [50, 52];
  const head = maxDiv(mainT) ?? maxDiv(subT);
  const nick = encodeURIComponent(nickname);
  const name = (spId: number) => playerNames.get(spId) ?? `선수 ${spId}`;
  const now = squadHistory(played)[0];
  const typeLabel = TYPES.find((t) => t.id === type)?.label;
  // 받은 판 수가 요청보다 적으면 더 오래된 경기가 없다.
  const more = played.length + skipped < count ? [] : MATCH_COUNTS.filter((n) => n > count);
  const form = played.slice(0, FORM_COUNT);

  return (
    <>
      <SearchForm defaultValue={nickname} />

      <div className="rc-l3 mt-8">
        {head && <DivisionIcon id={head.division} matchType={head.matchType} px={72} />}
        <div className="rc-l3-k"><span className="num">LV {profile.level}</span><small>구단주 레벨</small></div>
        <div className="rc-l3-b">
          <h1>{profile.nickname}</h1>
          <p>공식경기 최고 {divName(50)}, 감독모드 최고 {divName(52)}</p>
        </div>
        <div className="rc-l3-t">{typeLabel}</div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-mute" aria-label="구단주 정보">
        <li><Term name="구단주 레벨" /> <span className="num text-chalk">{profile.level}</span></li>
        {controller && <li>최근 경기는 대부분 {controller === "pad" ? "패드" : "키보드"}로 했어요</li>}
      </ul>

      <DivisionCard main={maxDiv(mainT)} mainT={mainT} sub={maxDiv(subT)} subT={subT} />

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="경기 종류">
        {TYPES.map((t) => (
          <Link key={t.id} href={`/record/${nick}?type=${t.id}${count !== MATCH_COUNTS[0] ? `&n=${count}` : ""}`} className="chip" aria-current={t.id === type ? "page" : undefined}>
            {t.label}
          </Link>
        ))}
      </nav>
      <p className="mt-4 flex flex-wrap gap-2">
        <Link href={`/analysis/${nick}`} className="btn pri">약점 진단 보기</Link>
        <Link href={`/analysis/${nick}/history?type=${type}`} className="btn ghost">스쿼드 히스토리</Link>
      </p>
      <p className="mt-3 text-mute">게임 기록은 2시간 늦게 반영돼요. 방금 끝난 경기는 아직 안 보일 수 있어요.</p>

      {played.length === 0 ? (
        <p className="box mt-8 p-6 text-lg font-bold" role="status">이 종류의 경기 기록이 없어요. 위에서 다른 경기 종류를 눌러 보세요.</p>
      ) : (
        <>
          <h2 className="sr-only">최근 {typeLabel} 요약</h2>
          <dl className="rc-sum mt-8">
            <div><dt>최근 {sum.total}경기</dt><dd>{sum.win}승 {sum.draw}무 {sum.lose}패</dd></div>
            <div><dt>승률</dt><dd>{sum.winRate ?? "-"}<small>%</small></dd></div>
            <div><dt>경기당 득점</dt><dd>{sum.avgFor ?? "-"}<small>실점 {sum.avgAgainst ?? "-"}</small></dd></div>
            <div>
              <dt>최근 흐름</dt>
              <dd>
                <ol className="rc-form" aria-label={`최근 ${form.length}경기 결과, 왼쪽이 가장 최근: ${form.map((p) => p.me.result).join(" ")}`}>
                  {form.map((p) => <li key={p.match.id} className={RES_CLASS[p.me.result]} aria-hidden="true">{p.me.result}</li>)}
                </ol>
              </dd>
            </div>
          </dl>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-mute">최근 {sum.total}판 결과, 왼쪽이 가장 최근</span>
            <ol className="rc-form !mt-0" aria-label={`최근 ${sum.total}판 결과, 왼쪽이 가장 최근: ${played.map((p) => p.me.result).join(" ")}`}>
              {played.map((p) => <li key={p.match.id} className={RES_CLASS[p.me.result]} aria-hidden="true">{p.me.result}</li>)}
            </ol>
          </div>
          <p className="mt-3 text-mute">
            승률은 비긴 경기도 빼지 않고 {sum.total}판으로 나눴어요. <Term name="몰수승" />·<Term name="몰수패" /> 경기는 골 평균과 슛 기록에서 뺐어요. 승패에는 넣었어요.
            {skipped > 0 && ` 상대 기록이 없는 ${skipped}판은 통째로 뺐어요.`}
          </p>
          {shots.inRate !== null && shots.outRate !== null && (
            <p className="rc-lead mt-5">
              박스 안 슛은 <em className="num">{shots.inRate}%</em>, 박스 밖 슛은 <em className="num">{shots.outRate}%</em>가 골이 됐어요.
            </p>
          )}
          {more.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
              {more.map((n) => (
                <Link key={n} href={`/record/${nick}?type=${type}&n=${n}`} className="btn ghost">최근 {n}판 보기</Link>
              ))}
              <p className="text-mute">처음 여는 판이 많으면 한 판씩 차례로 불러와서 {more.map((n) => `${n}판은 최대 약 ${loadSeconds(n)}초`).join(", ")} 걸려요. 한 번 본 경기는 저장돼서 다음엔 바로 떠요.</p>
            </div>
          )}

          <section aria-labelledby="match-h">
            <div className="rc-sect"><h2 id="match-h">최근 경기</h2><span className="text-mute">{typeLabel}, 줄을 누르면 펼쳐져요</span></div>
            <p className="text-mute"><Term name="점유율" />과 <Term name="평점" />은 내 팀 기준이에요.</p>
            <div className="rc-matches">
              {played.map((p, i) => (
                <MatchRow key={p.match.id} p={p} open={i === 0} top={topPlayers.get(p.match.id) ?? []} playerNames={playerNames} positionNames={positionNames} />
              ))}
            </div>
          </section>

          <section aria-labelledby="shot-h">
            <div className="rc-sect"><h2 id="shot-h">어디서 슛을 했나요</h2><span className="text-mute">최근 {sum.realCount}판, 위쪽이 상대 골대</span></div>
            <div className="box p-5 mt-3">
              <ShotMap shots={shots.shots} />
              <dl className="mt-8 grid md:grid-cols-3 gap-6">
                <Rate label={<><Term name="페널티 박스" /> 안 슛의 골 비율</>} rate={shots.inRate} shots={shots.inShots} />
                <Rate label={<><Term name="페널티 박스" /> 밖 슛의 골 비율</>} rate={shots.outRate} shots={shots.outShots} />
                <div>
                  <dt className="font-bold">득점 유형</dt>
                  <dd className="mt-1 text-mute">
                    {goalTypes(shots.shots).length === 0
                      ? "넣은 골이 아직 없어요."
                      : goalTypes(shots.shots).map((g) => `${g.label} ${g.count}골`).join(", ")}
                  </dd>
                  <dd className="text-mute">헤더 골은 모두 <span className="num">{shots.headerGoals}</span>개예요.</dd>
                </div>
              </dl>
            </div>
          </section>

          <section aria-labelledby="pl-h">
            <div className="rc-sect"><h2 id="pl-h">내 선수별 성적</h2></div>
            <div className="box p-5 mt-3">
              <p className="text-mute">최근 {sum.realCount}판(몰수 제외)에서 뛴 선수예요. 교체로 들어와 뛴 경기도 출전에 넣었어요. 출전 3판 미만은 흐리게 보여요. 이름을 누르면 선수 정보로 가요.</p>
              <PlayerTable rows={playerStats(played)} name={name} positionNames={positionNames} />
            </div>
          </section>

          {now && (
            <section aria-labelledby="now-h">
              <div className="rc-sect"><h2 id="now-h">지금 쓰는 선발</h2><Link href={`/analysis/${nick}/history?type=${type}`} className="inline-flex items-center min-h-11 font-semibold text-amber">언제 바꿨는지 보기</Link></div>
              <div className="box p-5 mt-3">
                <p className="mb-4 text-mute">
                  가장 최근 경기({formatMatchDate(now.to)})의 선발이에요. <Term name="포메이션" />은 선발 포지션으로 센 추정이에요(비공식): {now.formations[0]?.name}.
                </p>
                <Pitch starters={now.starters} name={name} positionNames={positionNames} cards={nowCards} colorRows={nowColors} formation={now.formations[0]?.name} />
                <LineupLinks now={now} positionNames={positionNames} />
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}

function Rate({ label, rate, shots }: { label: React.ReactNode; rate: number | null; shots: number }) {
  return (
    <div>
      <dt className="font-bold">{label} <span className="num text-amber">{rate === null ? "-" : `${rate}%`}</span></dt>
      {rate !== null && <dd className="mt-2"><span className="rc-bar me"><i style={{ width: `${rate}%` }} /></span></dd>}
      <dd className="mt-1 text-mute">{shots === 0 ? "이 구역에서 찬 슛이 없어요." : <>슛 <span className="num">{shots}</span>개 중 골 비율이에요.</>}</dd>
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

function forfeitText(me: Played["me"], opp: Played["opp"]) {
  if (me.endType === 0 && opp.endType === 0) return null;
  return me.endType === 1 || opp.endType === 2 ? ("몰수승" as const) : ("몰수패" as const);
}

function MatchRow({ p, open, top, playerNames, positionNames }: { p: Played; open: boolean; top: Played["me"]["players"]; playerNames: Map<number, string>; positionNames: Map<number, string> }) {
  const { me, opp, match } = p;
  const forfeit = forfeitText(me, opp);
  const goalsOf = (s: Played["me"]) => s.shots.filter((x) => x.result === SHOT.goal).map((x) => goalMinute(x.time));
  const mine = goalsOf(me);
  const theirs = goalsOf(opp);
  const end = timelineEnd([...mine, ...theirs]);
  const pos = (m: number) => `${Math.min(m / end, 1) * 100}%`;
  const c = countShots(me.shots);
  const myPass = passRate(me.pass.total);
  const oppPass = passRate(opp.pass.total);
  return (
    <details open={open} className="rc-match">
      <summary>
        <span className="rc-bug">
          <span className={`rc-rs ${RES_CLASS[me.result]}`}>{me.result}</span>
          <span className="tm">{me.nickname}</span>
          <span className="sc" aria-label={`${me.goals} 대 ${opp.goals}`}>{me.goals}<i aria-hidden="true">:</i>{opp.goals}</span>
          <span className="tm op">{opp.nickname}</span>
        </span>
        <span className="rc-when">
          <b className="num">{formatMatchDate(match.date)}</b>
          {forfeit && <span className="font-bold text-chalk"><Term name={forfeit} /> </span>}점유율 <span className="num">{me.possession}%</span>, 평점 <span className="num">{me.rating.toFixed(1)}</span>
        </span>
        <span className="rc-more" aria-hidden="true" />
      </summary>

      <div className="rc-body">
        <div>
          <h3>내 슛 위치</h3>
          {me.shots.length === 0 ? (
            <p className="text-mute">이 경기에서 찬 슛이 없어요.</p>
          ) : (
            <>
              <ShotPitch shots={me.shots} label={`슛 ${me.shots.length}개 중 골 ${c.goal}개, 유효슛 ${c.on}개, 빗나감 ${c.off}개. 위쪽이 상대 골대예요.`} />
              <ShotKey counts={c} />
            </>
          )}
        </div>

        <div>
          <h3>이 경기 기록 <span className="text-mute font-medium">왼쪽이 나예요</span></h3>
          <dl>
            <Cmp label="슛" a={me.shoot.total} b={opp.shoot.total} />
            <Cmp label={<Term name="유효슛" />} a={me.shoot.effective} b={opp.shoot.effective} />
            <Cmp label={<Term name="점유율" />} a={me.possession} b={opp.possession} unit="%" />
            {myPass !== null && oppPass !== null && <Cmp label="패스 성공률" a={myPass} b={oppPass} unit="%" />}
            <Cmp label="태클 성공" a={me.defence.tackleSuccess} b={opp.defence.tackleSuccess} />
            <Cmp label={<Term name="평점" />} a={me.rating} b={opp.rating} fixed />
          </dl>
          <p className="mt-2">
            <Link href={`/record/${encodeURIComponent(opp.nickname)}`} className="btn ghost">{opp.nickname} 전적 보기</Link>
          </p>
        </div>

        <div className="rc-full">
          <h3>골이 나온 시간</h3>
          <div className="relative mt-10 mb-14 h-2 bg-rule" role="img" aria-label={`득점 타임라인. 내 골 ${mine.map((m) => `${m}분`).join(", ") || "없음"}. 상대 골 ${theirs.map((m) => `${m}분`).join(", ") || "없음"}.`}>
            <span className="absolute -top-2 h-6 border-l-2 border-mute/40" style={{ left: pos(45) }} aria-hidden="true" />
            {end > 90 && <span className="absolute -top-2 h-6 border-l-2 border-mute/40" style={{ left: pos(90) }} aria-hidden="true" />}
            <span className="absolute -bottom-12 left-0 text-mute num">0분</span>
            <span className="absolute -bottom-12 -translate-x-1/2 text-mute num" style={{ left: pos(45) }}>45분</span>
            {end > 90 && <span className="absolute -bottom-12 -translate-x-1/2 text-mute num" style={{ left: pos(90) }}>90분</span>}
            <span className="absolute -bottom-12 right-0 text-mute num">{end}분</span>
            {mine.map((m, i) => (
              <span key={`m${i}`}>
                <span className="absolute -top-8 -translate-x-1/2 font-bold num text-amber" style={{ left: pos(m) }}>{m}&apos;</span>
                <span className="absolute -top-1 -translate-x-1/2 w-4 h-4 rounded-full bg-amber border-2 border-night" style={{ left: pos(m) }} />
              </span>
            ))}
            {theirs.map((m, i) => (
              <span key={`t${i}`}>
                <span className="absolute -top-1 -translate-x-1/2 w-4 h-4 bg-chalk border-2 border-night" style={{ left: pos(m) }} />
                <span className="absolute top-4 -translate-x-1/2 font-bold num" style={{ left: pos(m) }}>{m}&apos;</span>
              </span>
            ))}
          </div>
          <p className="text-mute">위의 동그라미가 내 골, 아래 네모가 상대 골이에요. 시간은 비공식 추정이라 몇 분 어긋날 수 있어요.</p>
        </div>

        <div className="rc-full grid md:grid-cols-2 gap-x-10 gap-y-6">
          <div>
            <h3>패스 종류별 성공률</h3>
            <dl className="grid grid-cols-[96px_1fr_80px] items-center gap-x-3 gap-y-2">
              {PASS_ROWS.map(({ key, label }) => {
                const s: PassStat = me.pass[key];
                return <PassLine key={key} label={key === "through" ? <Term name="스루 패스" /> : label} rate={passRate(s)} tries={s.try} />;
              })}
            </dl>
            <p className="mt-2 text-mute">괄호 안은 시도 횟수예요.</p>
          </div>
          <div>
            <h3>수비</h3>
            <dl className="grid grid-cols-2 gap-4">
              <div><dt className="text-mute">태클 성공</dt><dd className="num text-xl font-bold">{me.defence.tackleSuccess} / {me.defence.tackleTry}</dd></div>
              <div><dt className="text-mute">블록 성공</dt><dd className="num text-xl font-bold">{me.defence.blockSuccess} / {me.defence.blockTry}</dd></div>
            </dl>
          </div>
        </div>

        {top.length > 0 && (
          <div className="rc-full">
            <h3>평점 높은 선수</h3>
            <ol className="grid sm:grid-cols-3 gap-3">
              {top.map((pl) => (
                <li key={`${pl.spId}-${pl.position}`} className="bg-stand2 rounded-lg p-3 min-w-0">
                  <p className="font-bold truncate"><Link href={`/player/${pl.spId}`} className="inline-flex items-center min-h-11 underline-offset-4 hover:underline">{playerNames.get(pl.spId) ?? `선수 ${pl.spId}`}</Link> <span className="num text-amber">{pl.rating.toFixed(1)}</span></p>
                  <p className="mt-0.5 text-mute">
                    <span className={`pos ${posClass(pl.position)}`}>{positionNames.get(pl.position) ?? ""}</span> <span className={`grade gb ${gbClass(pl.grade)}`}>{pl.grade}강</span>{" "}
                    {[pl.goal > 0 && `${pl.goal}골`, pl.assist > 0 && `${pl.assist}도움`, pl.shoot > 0 && `슛 ${pl.shoot}개 중 ${pl.effectiveShoot}개 유효슛`].filter(Boolean).join(", ")}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </details>
  );
}

/** 나(왼쪽, 호박) 대 상대(오른쪽) 막대. 둘 다 0이면 반반. */
function Cmp({ label, a, b, unit = "", fixed = false }: { label: React.ReactNode; a: number; b: number; unit?: string; fixed?: boolean }) {
  const f = (v: number) => (fixed ? v.toFixed(1) : `${v}${unit}`);
  const zero = a + b === 0;
  return (
    <div className="rc-cmp">
      <dt>{label}</dt>
      <dd className="a">{f(a)}</dd>
      <dd className="tr" aria-hidden="true"><i style={{ flex: zero ? 1 : a }} /><i style={{ flex: zero ? 1 : b }} /></dd>
      <dd className="b"><span className="sr-only">상대 </span>{f(b)}</dd>
    </div>
  );
}

function PassLine({ label, rate, tries }: { label: React.ReactNode; rate: number | null; tries: number }) {
  return (
    <>
      <dt>{label}</dt>
      <dd><span className="rc-bar me"><i style={{ width: `${rate ?? 0}%` }} /></span></dd>
      <dd className="num text-right">{rate === null ? "-" : `${rate}%`} <span className="text-mute">({tries})</span></dd>
    </>
  );
}


const MODE_LABEL: Record<number, "공식경기" | "감독모드"> = { 50: "공식경기", 52: "감독모드" };

/** 등급 정보 카드. Open API(user/maxdivision)는 모드별 역대 최고 등급과 달성일만 준다. */
function DivisionCard({ main, mainT, sub, subT }: { main?: MaxDivision; mainT: number; sub?: MaxDivision; subT: number }) {
  return (
    <section className="box rc-div mt-4" aria-labelledby="rc-div-h">
      <h2 id="rc-div-h"><Term name="등급" /> 정보</h2>
      <div className="rc-div-main">
        {main ? <DivisionIcon id={main.division} matchType={mainT} px={56} /> : null}
        <div>
          <b>{main ? divisionName(main.division) : "기록 없음"}</b>
          <p className="text-mute">역대 최고{main && <span className="num"> · {formatAchieved(main.achievementDate)}</span>}</p>
        </div>
        <span className="chip"><Term name={MODE_LABEL[mainT]} /></span>
      </div>
      <p className="rc-div-row">
        <span><Term name={MODE_LABEL[subT]} /></span>
        {sub && <DivisionIcon id={sub.division} matchType={subT} px={28} />}
        <b>{sub ? divisionName(sub.division) : "기록 없음"}</b>
        {sub && <span className="num">{formatAchieved(sub.achievementDate)}</span>}
      </p>
    </section>
  );
}
