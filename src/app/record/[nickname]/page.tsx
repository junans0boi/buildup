import type { Metadata } from "next";
import { colorIdsOf } from "@/lib/teamcolor/active";
import { colorRows } from "@/lib/teamcolor/queries";
import Link from "next/link";
import { SwitchArea, SwitchBody, SwitchLink } from "@/components/ModeSwitch";
import { LinkPending } from "@/components/LinkPending";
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
import { formationRecord } from "@/lib/analysis/diagnose";
import { MATCH_TYPES, formatAchieved, formatMatchDate, goalMinute, goalTypes, mainController, passRate, pickSides, playerStats, SHOT, shotTypeShare, summarize, summarizeShots, timelineEnd, type Played } from "@/lib/record/stats";
import { LOAD_NOTE, LookupHelp, loadSeconds } from "../LookupHelp";
import { LineupLinks, Pitch, posClass } from "../Pitch";
import { PitchPrices, SquadValue } from "../PitchPrice";
import { PlayerTable } from "../PlayerTable";
import { SearchForm } from "../SearchForm";
import { CurrentRank } from "../CurrentRank";
import { NowDivision } from "../NowDivision";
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

function Record({ nickname, type, count, data }: { nickname: string; type: number; count: number; data: Loaded }) {
  const { skipped, profile, divisions, played, topPlayers, nowCards, nowColors, playerNames, positionNames } = data;
  const sum = summarize(played);
  const shots = summarizeShots(played);
  const controller = mainController(played);
  const maxDiv = (t: number) => divisions.find((d) => d.matchType === t);
  // 등급 정보는 지금 보는 모드(감독모드면 감독모드, 아니면 공식경기) 먼저
  const [mainT, subT] = type === 52 ? [52, 50] : [50, 52];
  const head = maxDiv(mainT) ?? maxDiv(subT);
  const nick = encodeURIComponent(nickname);
  const name = (spId: number) => playerNames.get(spId) ?? `선수 ${spId}`;
  const now = squadHistory(played)[0];
  const typeLabel = TYPES.find((t) => t.id === type)?.label;
  // 받은 판 수가 요청보다 적으면 더 오래된 경기가 없다.
  const more = played.length + skipped < count ? [] : MATCH_COUNTS.filter((n) => n > count);
  const stats = playerStats(played);
  const top5 = [...stats].sort((a, b) => b.goals + b.assists - (a.goals + a.assists) || b.rating - a.rating).slice(0, 5);
  const streak = played.findIndex((p) => p.me.result !== played[0]?.me.result);
  const streakN = streak === -1 ? played.length : streak;
  const formations = formationRecord(played);
  const shotTypes = shotTypeShare(shots.shots);

  return (
    <>
      <SearchForm defaultValue={nickname} />

      <header className="box rc-prof mt-6">
        <NowDivision nickname={profile.nickname} best={head} px={72} empty={<span className="rc-prof-none" aria-hidden="true" />} />
        <div className="min-w-0">
          <h1>{profile.nickname}</h1>
          <p className="text-mute">
            <Term name="구단주 레벨">LV</Term> <b className="num text-chalk">{profile.level}</b>
            {controller && <> · {controller === "pad" ? "패드" : "키보드"}</>}
          </p>
        </div>
        <dl className="rc-prof-div">
          <CurrentRank nickname={profile.nickname} />
          {[50, 52].map((t) => {
            const d = maxDiv(t);
            return (
              <div key={t}>
                <dt>{MODE_LABEL[t]} 최고</dt>
                <dd>{d && <DivisionIcon id={d.division} matchType={t} px={28} />}<b>{d ? divisionName(d.division) : "기록 없음"}</b></dd>
              </div>
            );
          })}
        </dl>
        <p className="rc-prof-act">
          <Link href={`/analysis/${nick}`} className="btn pri">약점 진단<LinkPending /></Link>
          <Link href={`/analysis/${nick}/history?type=${type}`} className="btn ghost">스쿼드 히스토리<LinkPending /></Link>
        </p>
      </header>

      <SwitchArea current={`${type}-${count}`}>
      <nav className="rc-tabs mt-4" aria-label="경기 종류">
        {TYPES.map((t) => (
          <SwitchLink key={t.id} k={`${t.id}-${count}`} href={`/record/${nick}?type=${t.id}${count !== MATCH_COUNTS[0] ? `&n=${count}` : ""}`} pendingLabel={`${t.label} 기록 조회 중…`}>
            {t.label}
          </SwitchLink>
        ))}
      </nav>
      <SwitchBody>
      <p className="mt-2 text-[14px] text-mute">기록은 2시간 늦게 반영돼요.</p>

      {played.length === 0 ? (
        <p className="box mt-6 p-6 text-lg font-bold" role="status">이 종류의 경기 기록이 없어요. 위에서 다른 경기 종류를 눌러 보세요.</p>
      ) : (
        <>
          <div className="rc-grid mt-4">
            <div className="rc-col">
              <section className="box rc-card" aria-labelledby="sum-h">
                <h2 id="sum-h">최근 {sum.total}경기 승률 <small>{typeLabel}</small></h2>
                <div className="rc-sumcard">
                  <div className="rc-donut" role="img" aria-label={`${sum.win}승 ${sum.draw}무 ${sum.lose}패, 승률 ${sum.winRate ?? 0}%`}
                    style={{ "--w": `${(sum.win / sum.total) * 100}%`, "--d": `${((sum.win + sum.draw) / sum.total) * 100}%` } as React.CSSProperties}>
                    <b className="num">{sum.winRate ?? "-"}<small>%</small></b>
                  </div>
                  <dl className="rc-kpi">
                    <div><dt>전적</dt><dd className="num">{sum.win}승 {sum.draw}무 {sum.lose}패</dd></div>
                    <div><dt>현재 기록</dt><dd className="num">{streakN}연{played[0].me.result}</dd></div>
                    <div><dt>평균 득점</dt><dd className="num">{sum.avgFor ?? "-"}</dd></div>
                    <div><dt>평균 실점</dt><dd className="num">{sum.avgAgainst ?? "-"}</dd></div>
                  </dl>
                </div>
                <ol className="rc-form px-4" aria-label={`최근 ${sum.total}판 결과, 왼쪽이 가장 최근: ${played.map((p) => p.me.result).join(" ")}`}>
                  {played.map((p) => <li key={p.match.id} className={RES_CLASS[p.me.result]} aria-hidden="true">{p.me.result}</li>)}
                </ol>
                <p className="rc-note">
                  왼쪽이 최근 · <Term name="몰수승" />·<Term name="몰수패" />는 골 평균에서 뺌{skipped > 0 && ` · 상대 기록 없는 ${skipped}판 제외`}
                </p>
                {more.length > 0 && (
                  <p className="flex flex-wrap gap-2 px-4 pb-4">
                    {more.map((n) => (
                      <SwitchLink key={n} k={`${type}-${n}`} href={`/record/${nick}?type=${type}&n=${n}`} on="chip" title={`처음 여는 판은 최대 약 ${loadSeconds(n)}초 걸려요`} pendingLabel={`최근 ${n}판 기록 조회 중…`}>최근 {n}판</SwitchLink>
                    ))}
                  </p>
                )}
              </section>

              <DivisionCard main={maxDiv(mainT)} mainT={mainT} sub={maxDiv(subT)} subT={subT} />

              {top5.length > 0 && (
                <section className="box rc-card" aria-labelledby="top-h">
                  <h2 id="top-h">주력 선수 TOP5 <small>공격포인트 순</small></h2>
                  <ol className="rc-top">
                    {top5.map((r, i) => (
                      <li key={r.spId}>
                        <span className="rc-top-n num">{i + 1}</span>
                        <span className={`pos ${posClass(r.position)}`}>{r.position === 28 ? "교체" : (positionNames.get(r.position) ?? "")}</span>
                        <Link href={`/player/${r.spId}`} className="rc-top-name">{name(r.spId)}</Link>
                        <span className="num text-mute">{r.apps}경기</span>
                        <span className="num">{r.goals}골 {r.assists}도움</span>
                        <span className="num text-amber font-bold">{r.rating.toFixed(1)}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </div>

            {now && (
              <section className="box rc-card" aria-labelledby="now-h">
                <h2 id="now-h">지금 쓰는 스쿼드 <small>{formatMatchDate(now.to)} 선발 · <Term name="포메이션" /> 추정</small></h2>
                <div className="p-4">
                  <PitchPrices keys={now.starters.map((s) => [s.spId, s.grade])}>
                    <SquadValue />
                    <Pitch starters={now.starters} name={name} positionNames={positionNames} cards={nowCards} colorRows={nowColors} formation={now.formations[0]?.name} price />
                  </PitchPrices>
                  <LineupLinks now={now} positionNames={positionNames} />
                </div>
              </section>
            )}
          </div>

          <div className="rc-grid mt-4">
            <div className="rc-col">
            <section className="box rc-card" aria-labelledby="fm-h">
              <h2 id="fm-h"><Term name="포메이션" /> 분석</h2>
              {formations.length === 0 ? <p className="rc-note">포메이션을 알 수 있는 경기가 없어요.</p> : (
                <ul className="rc-rows">
                  {formations.map((f, i) => (
                    <li key={f.name}>
                      <b className="num">{f.name}</b>{i === 0 && <span className="chip rc-tag">주 포메이션</span>}
                      <span className="num text-mute">{f.games}전 {f.win}승 {f.draw}무 {f.lose}패</span>
                      <span className={`num font-bold ${f.winRate >= 50 ? "text-amber" : ""}`}>{f.winRate}%</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="box rc-card" aria-labelledby="st-h">
              <h2 id="st-h">슛 타입 분포 <small>{shots.shots.length}개</small></h2>
              {shotTypes.length === 0 ? <p className="rc-note">찬 슛이 없어요.</p> : (
                <ul className="rc-rows">
                  {shotTypes.map((s) => (
                    <li key={s.label} className="rc-shotrow">
                      <span className="font-bold">{s.label}</span>
                      <span className="rc-bar me"><i style={{ width: `${s.share}%` }} /></span>
                      <span className="num">{s.share}%</span>
                      <span className="num text-mute">{s.tries}회 {s.goals}골</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            </div>

            <section className="box rc-card" aria-labelledby="shot-h">
              <h2 id="shot-h">슛 위치 <small>위쪽이 상대 골대</small></h2>
              <div className="p-4">
                <ShotMap shots={shots.shots} />
                <dl className="mt-4 grid grid-cols-2 gap-4">
                  <Rate label={<><Term name="페널티 박스" /> 안</>} rate={shots.inRate} shots={shots.inShots} />
                  <Rate label="박스 밖" rate={shots.outRate} shots={shots.outShots} />
                </dl>
                <p className="mt-3 text-mute">
                  득점 유형: {goalTypes(shots.shots).length === 0 ? "골 없음" : goalTypes(shots.shots).map((g) => `${g.label} ${g.count}`).join(", ")}
                </p>
              </div>
            </section>
          </div>

          <section className="box rc-card mt-4" aria-labelledby="pl-h">
            <h2 id="pl-h">선수 지표 <small>최근 {sum.realCount}판, 몰수 제외 · 3판 미만은 흐리게</small></h2>
            <div className="px-4 pb-2">
              <PlayerTable rows={stats} name={name} positionNames={positionNames} />
            </div>
          </section>

          <section className="mt-4" aria-labelledby="match-h">
            <div className="rc-sect !mt-6"><h2 id="match-h">최근 경기</h2><span className="text-mute">줄을 누르면 펼쳐져요 · <Term name="점유율" />·<Term name="평점" />은 내 팀 기준</span></div>
            <div className="rc-matches">
              {played.map((p, i) => (
                <MatchRow key={p.match.id} p={p} open={i === 0} top={topPlayers.get(p.match.id) ?? []} playerNames={playerNames} positionNames={positionNames} />
              ))}
            </div>
          </section>
        </>
      )}
      </SwitchBody>
      </SwitchArea>
    </>
  );
}

function Rate({ label, rate, shots }: { label: React.ReactNode; rate: number | null; shots: number }) {
  return (
    <div>
      <dt className="font-bold">{label} <span className="num text-amber">{rate === null ? "-" : `${rate}%`}</span></dt>
      {rate !== null && <dd className="mt-2"><span className="rc-bar me"><i style={{ width: `${rate}%` }} /></span></dd>}
      <dd className="mt-1 text-mute num">{shots === 0 ? "슛 없음" : `슛 ${shots}개 중 골 비율`}</dd>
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

/** 등급 정보 카드. Open API(user/maxdivision)는 모드별 역대 최고 등급과 달성일만 준다. 지금 공식경기 등급은 머리 띠(CurrentRank). */
function DivisionCard({ main, mainT, sub, subT }: { main?: MaxDivision; mainT: number; sub?: MaxDivision; subT: number }) {
  return (
    <section className="box rc-card rc-div" aria-labelledby="rc-div-h">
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
