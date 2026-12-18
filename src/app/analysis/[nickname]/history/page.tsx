import type { Metadata } from "next";
import { colorIdsOf } from "@/lib/teamcolor/active";
import { colorRows } from "@/lib/teamcolor/queries";
import Link from "next/link";
import { SwitchArea, SwitchBody, SwitchLink } from "@/components/ModeSwitch";
import { LinkPending } from "@/components/LinkPending";
import { Suspense } from "react";
import { connection } from "next/server";
import { Term } from "@/components/Term";
import { createPool } from "@/db/pool";
import { bestLineups, diffLineup, MIN_LINEUP_GAMES, squadHistory, type Change } from "@/lib/analysis/history";
import { DailyLimitError } from "@/lib/nexon/client";
import { NicknameNotFoundError, createRecordApi } from "@/lib/nexon/record";
import { nexon } from "@/lib/nexon/server";
import { MATCH_TYPES, formatMatchDate, pickSides } from "@/lib/record/stats";
import { LookupHelp } from "../../../record/LookupHelp";
import { LineupLinks, Pitch } from "../../../record/Pitch";
import { squadCards } from "@/lib/squad/queries";
import { SearchForm } from "../../../record/SearchForm";
import "../../../record/record.css"; // 자막 판·막대 등 전적 화면과 같은 모양을 쓴다

export const metadata: Metadata = { title: "스쿼드 히스토리 - 빌드업" };

// shortcut: 최근 50판만 본다(최대 100). 처음 조회하는 닉네임은 경기 상세를 최대 50번 불러서 한도를 아끼려고 줄였다. 서비스 키로 바꾸면 100으로 늘린다.
const COUNT = 50;

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

async function load(nickname: string, type: number) {
  const pool = createPool();
  try {
    const api = createRecordApi(nexon(), pool);
    const ouid = await api.findOuid(nickname);
    const [profile, ids] = await Promise.all([api.profile(ouid), api.recentMatchIds(ouid, type, COUNT)]);
    const details = await Promise.all(ids.map((id) => api.matchDetail(id)));
    const played = details.flatMap((m) => pickSides(m, ouid) ?? []);
    const spIds = [...new Set(played.flatMap((p) => p.me.players.map((x) => x.spId)))];
    const [playerRows, posRows, classRows, nowCards] = await Promise.all([
      pool.query("select spid, name, class_id from meta_player where spid = any($1::int[])", [spIds]),
      pool.query("select id, name from meta_position"),
      pool.query("select id, name from meta_class"),
      squadCards(squadHistory(played)[0]?.starters.map((s) => s.spId) ?? []),
    ]);
    // 클래스 이름은 "26KB (26 K-League Best)" 꼴이라 앞부분만 쓴다.
    const cls = new Map<number, string>(classRows.rows.map((r) => [r.id, String(r.name).split(" ")[0]]));
    return {
      profile,
      played,
      skipped: ids.length - played.length,
      nowCards,
      nowColors: await colorRows(colorIdsOf(nowCards.values())),
      cardName: new Map<number, string>(playerRows.rows.map((r) => [r.spid, `${r.name} ${cls.get(r.class_id) ?? ""}`.trim()])),
      positionNames: new Map<number, string>(posRows.rows.map((r) => [r.id, r.name])),
    };
  } finally {
    await pool.end();
  }
}
type Loaded = Awaited<ReturnType<typeof load>>;

export default function HistoryPage({ params, searchParams }: PageProps<"/analysis/[nickname]/history">) {
  return (
    <main className="max-w-page mx-auto px-5 pt-7 pb-14">
      <Suspense fallback={<Shell nickname="" note={`최근 경기 ${COUNT}판을 모으는 중이에요. 처음 보는 닉네임은 30초쯤 걸려요.`} />}>
        <Result params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Result({ params, searchParams }: Pick<PageProps<"/analysis/[nickname]/history">, "params" | "searchParams">) {
  await connection(); // 요청 때마다 Open API·DB를 쓴다
  const nickname = decode((await params).nickname);
  const rawType = Number((await searchParams).type);
  const type = MATCH_TYPES.some((t) => t.id === rawType) ? rawType : 50;
  const self = `/analysis/${encodeURIComponent(nickname)}/history?type=${type}`;
  let data: Loaded;
  try {
    data = await load(nickname, type);
  } catch (e) {
    if (e instanceof NicknameNotFoundError) return <Shell nickname={nickname} note="닉네임을 찾을 수 없어요. 위 칸에서 고쳐 다시 검색해 주세요." help={{ notFound: true, retryHref: self }} />;
    if (e instanceof DailyLimitError) return <Shell nickname={nickname} note="오늘 조회할 수 있는 횟수를 모두 썼어요. 내일 다시 이용해 주세요." help={{ notFound: false, retryHref: self }} />;
    console.error("스쿼드 히스토리 실패", e);
    return <Shell nickname={nickname} note="기록을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요." help={{ notFound: false, retryHref: self }} />;
  }
  return <History nickname={nickname} type={type} data={data} />;
}

function Shell({ nickname, note, help }: { nickname: string; note: string; help?: { notFound: boolean; retryHref: string } }) {
  return (
    <>
      <SearchForm defaultValue={nickname} base="/analysis" suffix="/history" button="스쿼드 보기" />
      <p className="mt-8 text-lg font-bold" role="status">{note}</p>
      {help && <LookupHelp {...help} />}
    </>
  );
}

function History({ nickname, type, data }: { nickname: string; type: number; data: Loaded }) {
  const { profile, played, skipped, cardName, positionNames } = data;
  const periods = squadHistory(played);
  const best = bestLineups(periods);
  const label = MATCH_TYPES.find((t) => t.id === type)!.label;
  const games = periods.reduce((a, p) => a + p.record.total, 0);
  const formations = mergeFormations(periods.flatMap((p) => p.formations));
  const name = (spId: number) => cardName.get(spId) ?? `선수 ${spId}`;
  const headline =
    periods.length === 0
      ? `최근 ${label} 기록에서 선발 선수를 읽을 수 있는 경기가 없어요.`
      : periods.length === 1
        ? `최근 ${label} ${games}판 동안 같은 선발 11명(강화 포함)을 썼어요.`
        : `최근 ${label} ${games}판 동안 선발 스쿼드가 ${periods.length - 1}번 바뀌었어요.`;

  return (
    <>
      <SearchForm defaultValue={nickname} base="/analysis" suffix="/history" button="스쿼드 보기" />
      <div className="rc-l3 mt-8">
        <div className="rc-l3-k"><span className="num">LV {profile.level}</span><small>구단주 레벨</small></div>
        <div className="rc-l3-b">
          <h1>{profile.nickname}<span className="sr-only">의 스쿼드 히스토리</span></h1>
          <p>스쿼드 히스토리, 최근 {label} {games}판의 선발</p>
        </div>
        <div className="rc-l3-t">스쿼드 히스토리</div>
      </div>
      <p className="rc-lead mt-6 max-w-3xl">{headline}</p>
      <SwitchArea current={String(type)}>
      <nav className="mt-5 flex flex-wrap gap-2" aria-label="경기 종류">
        {MATCH_TYPES.map((t) => (
          <SwitchLink key={t.id} k={String(t.id)} href={`/analysis/${encodeURIComponent(nickname)}/history?type=${t.id}`} on="chip" pendingLabel={`${t.label} 스쿼드 조회 중…`}>
            {t.label}
          </SwitchLink>
        ))}
      </nav>
      <SwitchBody>
      <p className="mt-4 text-mute">
        상대 닉네임을 넣으면 상대가 요즘 세우는 선발과 <Term name="포메이션" />을 미리 볼 수 있어요.
      </p>
      <p className="mt-4 flex flex-wrap gap-2">
        <Link href={`/analysis/${encodeURIComponent(nickname)}`} className="btn ghost">플레이 분석<LinkPending /></Link>
        <Link href={`/record/${encodeURIComponent(nickname)}?type=${type}`} className="btn ghost">경기별 전적<LinkPending /></Link>
      </p>

      <div className="mt-8 space-y-8">
        <p className="text-mute">
          최근 {label} <span className="num">{played.length + skipped}</span>판 중 선발 11명을 읽을 수 있는 <span className="num">{games}</span>판을 봤어요
          {played.length + skipped - games > 0 && `(상대 기록이 없거나 몰수로 선수 기록이 빈 ${played.length + skipped - games}판은 뺐어요)`}. 선발 선수 카드나 <Term name="강화" />가 바뀔 때마다 새 기간으로 나눴어요. 자리만 옮긴 것은 같은 스쿼드로 보고 포메이션에서 따로 셌어요.
        </p>

        {periods.length > 0 && (
          <section className="rc-panel" aria-labelledby="now-h">
            <header><h2 id="now-h">지금 쓰는 선발</h2></header>
            <div className="p-5">
            <p className="text-mute">가장 최근 경기({formatMatchDate(periods[0].to)})의 선발이에요. 위가 공격, 아래가 골키퍼예요.</p>
            <div className="mt-5 grid md:grid-cols-[minmax(0,1fr)_280px] gap-8">
              <div className="min-w-0">
                <Pitch starters={periods[0].starters} name={name} positionNames={positionNames} cards={data.nowCards} colorRows={data.nowColors} formation={periods[0].formations[0]?.name} />
                <LineupLinks now={periods[0]} positionNames={positionNames} />
              </div>
              <div>
                <h3 className="font-bold">포메이션별 판 수</h3>
                <ul className="mt-3 space-y-2">
                  {formations.map((f) => (
                    <li key={f.name} className="flex justify-between">
                      <span className="font-semibold">{f.name}</span>
                      <span className="num">{f.count}판</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-mute">포메이션은 선발 포지션으로 센 추정이에요(비공식). 팀 전술·개인 전술 값은 Open API에 없어 보여 드리지 못해요.</p>
                <Link
                  href={`/community/new?${new URLSearchParams({ f: [...periods[0].formations].sort((a, b) => b.count - a.count)[0]?.name ?? "", spids: periods[0].starters.map((s) => s.spId).join(",") })}`}
                  className="mt-4 btn ghost"
                >
                  이 선발을 커뮤니티에 공유
                </Link>
              </div>
            </div>
            </div>
          </section>
        )}

        {periods.length > 1 && (
          <section className="rc-panel" aria-labelledby="best-h">
            <header><h2 id="best-h">선발 조합별 승률</h2></header>
            <div className="p-5">
            <p className="text-mute">같은 선발(카드·강화)로 {MIN_LINEUP_GAMES}판 넘게 한 조합만 승률 순으로 3개까지 보여 드려요. 판 수가 적으면 운이 크게 섞여요.</p>
            {best.length === 0 ? (
              <p className="mt-4 text-mute">{MIN_LINEUP_GAMES}판 이상 쓴 선발이 아직 없어요.</p>
            ) : (
              <ol className="mt-4 space-y-3">
                {best.map((b, i) => (
                  <li key={i} className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className="font-extrabold">{i + 1}위</span>
                    <span className="num font-bold text-amber">{b.winRate}%</span>
                    <span className="num text-mute">({b.games}판, {b.wins}승 {b.draws}무 {b.lose}패)</span>
                    <span>{lineupNote(diffLineup(periods[0].starters, b.starters), name)}</span>
                  </li>
                ))}
              </ol>
            )}
            </div>
          </section>
        )}

        {periods.length > 0 && (
          <section className="rc-panel" aria-labelledby="t-h">
            <header><h2 id="t-h">기간별 스쿼드 변화</h2></header>
            <div className="px-5 pt-4">
              <p className="text-mute">최근 기간이 위에 있어요. 날짜는 그 선발로 한 첫 경기와 마지막 경기예요.</p>
            </div>
            <ol className="mt-4 divide-y divide-rule border-t border-rule">
              {periods.map((p, i) => (
                <li key={`${p.from}-${i}`} className="px-5 py-5">
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className="font-extrabold">{formatMatchDate(p.from)} ~ {formatMatchDate(p.to)}</span>
                    <span className="num">{p.record.total}판 {p.record.win}승 {p.record.draw}무 {p.record.lose}패{p.record.winRate !== null && ` · 승률 ${p.record.winRate}%`}</span>
                    <span className="text-mute">{p.formations.map((f) => `${f.name} ${f.count}판`).join(", ")}</span>
                  </div>
                  {i === periods.length - 1 ? (
                    <p className="mt-2 text-mute">불러온 경기 중 가장 오래된 기간이라 그 전과 비교하지 않았어요.</p>
                  ) : (
                    <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                      {p.changes.map((c) => (
                        <li key={`${c.kind}-${c.spId}`}>{changeText(c, name)}</li>
                      ))}
                    </ul>
                  )}
                  <details className="mt-2">
                    <summary className="cursor-pointer font-bold text-amber min-h-11 flex items-center">선발 11명 보기</summary>
                    <ul className="mt-2 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1">
                      {p.starters.map((s) => (
                        <li key={s.spId}><span className="font-semibold">{positionNames.get(s.position) ?? s.position}</span> <PlayerLink spId={s.spId} name={name} /> <span className="num">{s.grade}강</span></li>
                      ))}
                    </ul>
                  </details>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="text-mute" aria-labelledby="u-h">
          <h2 id="u-h" className="font-bold text-chalk">비공식 기준과 한계</h2>
          <ul className="mt-1 list-disc pl-5">
            <li>최근 {COUNT}판까지만 봐요. 더 오래된 경기는 보이지 않아요.</li>
            <li>교체 선수는 빼고 선발 11명만 비교해요. 경기 기록에 남은 마지막 자리 기준이라, 경기 중 자리를 바꿨다면 바뀐 자리로 보여요.</li>
            <li>승률 좋은 선발은 {MIN_LINEUP_GAMES}판 이상 쓴 조합만 넣어요(빌드업이 정한 값).</li>
            <li>포메이션은 선발 포지션으로 센 추정이에요.</li>
            <li>특성·훈련코치·전술 설정은 경기 기록에 없어서 변화에 넣지 못해요.</li>
          </ul>
        </section>
      </div>
      </SwitchBody>
      </SwitchArea>
    </>
  );
}

function mergeFormations(list: { name: string; count: number }[]) {
  const m = new Map<string, number>();
  for (const f of list) m.set(f.name, (m.get(f.name) ?? 0) + f.count);
  return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

/** 조합을 지금 선발과 비교해 그 조합에만 있던 카드(강화가 다르면 그때 강화)를 적는다. */
function lineupNote(changes: Change[], name: (spId: number) => string) {
  if (changes.length === 0) return "지금 쓰는 선발과 같아요.";
  const then = changes.filter((c) => c.kind !== "out");
  return <>지금과 다른 선수: {then.map((c, i) => <span key={c.spId}>{i > 0 && ", "}<PlayerLink spId={c.spId} name={name} /> {c.grade}강</span>)}</>;
}

const PlayerLink = ({ spId, name }: { spId: number; name: (spId: number) => string }) => (
  <Link href={`/player/${spId}`} className="inline-flex items-center min-h-11 underline-offset-4 hover:underline">{name(spId)}</Link>
);

function changeText(c: Change, name: (spId: number) => string) {
  if (c.kind === "in") return <><b className="text-amber">들어옴</b> <PlayerLink spId={c.spId} name={name} /> {c.grade}강</>;
  if (c.kind === "out") return <><b className="text-warn">빠짐</b> <PlayerLink spId={c.spId} name={name} /> {c.grade}강</>;
  return <><b>{c.grade > c.from ? "강화" : "강화 내려감"}</b> <PlayerLink spId={c.spId} name={name} /> {c.from}강 → {c.grade}강</>;
}
