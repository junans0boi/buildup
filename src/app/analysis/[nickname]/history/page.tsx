import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Term } from "@/components/Term";
import { createPool } from "@/db/pool";
import { bestLineups, diffLineup, MIN_LINEUP_GAMES, squadHistory, type Change } from "@/lib/analysis/history";
import { DailyLimitError } from "@/lib/nexon/client";
import { NicknameNotFoundError, createRecordApi, type PlayerLine } from "@/lib/nexon/record";
import { nexon } from "@/lib/nexon/server";
import { MATCH_TYPES, formatMatchDate, pickSides } from "@/lib/record/stats";
import { SearchForm } from "../../../record/SearchForm";
import "../../../record/record.css"; // 경기 종류 탭(.type-tab)을 전적 화면과 같이 쓴다

export const metadata: Metadata = { title: "스쿼드 히스토리 - 빌드업" };

// shortcut: 최근 50판만 본다(user/match 한 번에 최대 100). 처음 조회하는 닉네임은 경기 상세를 최대 50번 불러서 한도를 아끼려고 줄였다. 서비스 키로 바꾸면 100으로 늘린다.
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
    const [profile, ids] = await Promise.all([api.profile(ouid), api.matchIds(ouid, type, COUNT)]);
    const details = await Promise.all(ids.map((id) => api.matchDetail(id)));
    const played = details.flatMap((m) => pickSides(m, ouid) ?? []);
    const spIds = [...new Set(played.flatMap((p) => p.me.players.map((x) => x.spId)))];
    const [playerRows, posRows, classRows] = await Promise.all([
      pool.query("select spid, name, class_id from meta_player where spid = any($1::int[])", [spIds]),
      pool.query("select id, name from meta_position"),
      pool.query("select id, name from meta_class"),
    ]);
    // 클래스 이름은 "26KB (26 K-League Best)" 꼴이라 앞부분만 쓴다.
    const cls = new Map<number, string>(classRows.rows.map((r) => [r.id, String(r.name).split(" ")[0]]));
    return {
      profile,
      played,
      skipped: ids.length - played.length,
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
    <main>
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
  let data: Loaded;
  try {
    data = await load(nickname, type);
  } catch (e) {
    if (e instanceof NicknameNotFoundError) return <Shell nickname={nickname} note="닉네임을 찾을 수 없어요. 띄어쓰기와 대소문자를 확인하고 다시 검색해 주세요." />;
    if (e instanceof DailyLimitError) return <Shell nickname={nickname} note="오늘 조회할 수 있는 횟수를 모두 썼어요. 내일 다시 이용해 주세요." />;
    console.error("스쿼드 히스토리 실패", e);
    return <Shell nickname={nickname} note="기록을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요." />;
  }
  return <History nickname={nickname} type={type} data={data} />;
}

function Shell({ nickname, note }: { nickname: string; note: string }) {
  return (
    <section className="band band-cut">
      <div className="max-w-page mx-auto px-5 pt-10 pb-20">
        <SearchForm defaultValue={nickname} base="/analysis" suffix="/history" button="스쿼드 보기" />
        <p className="mt-8 text-lg font-bold" role="status">{note}</p>
      </div>
    </section>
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
      <section className="band band-cut">
        <div className="max-w-page mx-auto px-5 pt-10 pb-16">
          <SearchForm defaultValue={nickname} base="/analysis" suffix="/history" button="스쿼드 보기" />
          <h1 className="mt-8 text-[30px] sm:text-[44px] leading-tight font-black tracking-tight break-all">{profile.nickname}의 스쿼드 히스토리</h1>
          <div className="mt-6 border-l-4 border-lime bg-white/5 px-5 py-4 max-w-2xl">
            <p className="text-lg font-bold">{headline}</p>
          </div>
          <div className="mt-8 flex flex-wrap" role="navigation" aria-label="경기 종류">
            {MATCH_TYPES.map((t) => (
              <Link key={t.id} href={`/analysis/${encodeURIComponent(nickname)}/history?type=${t.id}`} className="type-tab" aria-current={t.id === type ? "page" : undefined}>
                {t.label}
              </Link>
            ))}
          </div>
          <p className="mt-4 text-[15px] text-white/70">
            상대 닉네임을 넣으면 상대가 요즘 세우는 선발과 <Term name="포메이션" />을 미리 볼 수 있어요.{" "}
            <Link href={`/analysis/${encodeURIComponent(nickname)}`} className="underline underline-offset-4 hover:text-lime">플레이 분석으로 돌아가기</Link>
          </p>
        </div>
      </section>

      <div className="max-w-page mx-auto px-5 pt-8 pb-16 space-y-10">
        <p className="text-[15px] text-muted">
          최근 {label} <span className="num">{played.length + skipped}</span>판 중 선발 11명을 읽을 수 있는 <span className="num">{games}</span>판을 봤어요
          {played.length + skipped - games > 0 && `(상대 기록이 없거나 몰수로 선수 기록이 빈 ${played.length + skipped - games}판은 뺐어요)`}. 선발 선수 카드나 <Term name="강화" />가 바뀔 때마다 새 기간으로 나눴어요. 자리만 옮긴 것은 같은 스쿼드로 보고 포메이션에서 따로 셌어요.
        </p>

        {periods.length > 0 && (
          <section className="panel p-6" aria-labelledby="now-h">
            <h2 id="now-h" className="panel-head text-xl">지금 쓰는 선발</h2>
            <p className="mt-1 text-[15px] text-muted">가장 최근 경기({formatMatchDate(periods[0].to)})의 선발이에요. 위가 공격, 아래가 골키퍼예요.</p>
            <div className="mt-5 grid md:grid-cols-[1fr_280px] gap-8">
              <Pitch starters={periods[0].starters} name={name} positionNames={positionNames} />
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
                <p className="mt-3 text-[15px] text-muted">포메이션은 선발 포지션으로 센 추정이에요(비공식). 팀 전술·개인 전술 값은 Open API에 없어 보여 드리지 못해요.</p>
                <Link
                  href={`/community/new?${new URLSearchParams({ f: [...periods[0].formations].sort((a, b) => b.count - a.count)[0]?.name ?? "", spids: periods[0].starters.map((s) => s.spId).join(",") })}`}
                  className="mt-4 btn-ghost"
                >
                  이 선발을 커뮤니티에 공유
                </Link>
              </div>
            </div>
          </section>
        )}

        {periods.length > 1 && (
          <section className="panel p-6" aria-labelledby="best-h">
            <h2 id="best-h" className="panel-head text-xl">선발 조합별 승률</h2>
            <p className="mt-1 text-[15px] text-muted">같은 선발(카드·강화)로 {MIN_LINEUP_GAMES}판 넘게 한 조합만 승률 순으로 3개까지 보여 드려요. 판 수가 적으면 운이 크게 섞여요.</p>
            {best.length === 0 ? (
              <p className="mt-4 text-muted">{MIN_LINEUP_GAMES}판 이상 쓴 선발이 아직 없어요.</p>
            ) : (
              <ol className="mt-4 space-y-3">
                {best.map((b, i) => (
                  <li key={i} className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className="font-black">{i + 1}위</span>
                    <span className="num font-bold text-lime-ink">{b.winRate}%</span>
                    <span className="num text-[15px] text-muted">({b.games}판, {b.wins}승 {b.draws}무 {b.lose}패)</span>
                    <span className="text-[15px]">{lineupNote(diffLineup(periods[0].starters, b.starters), name)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {periods.length > 0 && (
          <section className="panel" aria-labelledby="t-h">
            <div className="px-6 pt-5">
              <h2 id="t-h" className="panel-head text-xl">기간별 스쿼드 변화</h2>
              <p className="mt-1 text-[15px] text-muted">최근 기간이 위에 있어요. 날짜는 그 선발로 한 첫 경기와 마지막 경기예요.</p>
            </div>
            <ol className="mt-4 divide-y divide-line border-t border-line">
              {periods.map((p, i) => (
                <li key={`${p.from}-${i}`} className="px-6 py-5">
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className="font-black">{formatMatchDate(p.from)} ~ {formatMatchDate(p.to)}</span>
                    <span className="num">{p.record.total}판 {p.record.win}승 {p.record.draw}무 {p.record.lose}패{p.record.winRate !== null && ` · 승률 ${p.record.winRate}%`}</span>
                    <span className="text-[15px] text-muted">{p.formations.map((f) => `${f.name} ${f.count}판`).join(", ")}</span>
                  </div>
                  {i === periods.length - 1 ? (
                    <p className="mt-2 text-[15px] text-muted">불러온 경기 중 가장 오래된 기간이라 그 전과 비교하지 않았어요.</p>
                  ) : (
                    <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
                      {p.changes.map((c) => (
                        <li key={`${c.kind}-${c.spId}`}>{changeText(c, name)}</li>
                      ))}
                    </ul>
                  )}
                  <details className="mt-2 text-[15px]">
                    <summary className="cursor-pointer font-bold">선발 11명 보기</summary>
                    <ul className="mt-2 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1">
                      {p.starters.map((s) => (
                        <li key={s.spId}><span className="font-semibold">{positionNames.get(s.position) ?? s.position}</span> {name(s.spId)} <span className="num">{s.grade}강</span></li>
                      ))}
                    </ul>
                  </details>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="text-[15px] text-muted" aria-labelledby="u-h">
          <h2 id="u-h" className="font-bold text-ink">비공식 기준과 한계</h2>
          <ul className="mt-1 list-disc pl-5">
            <li>최근 {COUNT}판까지만 봐요. 더 오래된 경기는 보이지 않아요.</li>
            <li>교체 선수는 빼고 선발 11명만 비교해요. 경기 기록에 남은 마지막 자리 기준이라, 경기 중 자리를 바꿨다면 바뀐 자리로 보여요.</li>
            <li>승률 좋은 선발은 {MIN_LINEUP_GAMES}판 이상 쓴 조합만 넣어요(빌드업이 정한 값).</li>
            <li>포메이션은 선발 포지션으로 센 추정이에요.</li>
            <li>특성·훈련코치·전술 설정은 경기 기록에 없어서 변화에 넣지 못해요.</li>
          </ul>
        </section>
      </div>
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
  const then = changes.filter((c) => c.kind !== "out").map((c) => `${name(c.spId)} ${c.grade}강`);
  return <>지금과 다른 선수: {then.join(", ")}</>;
}

function changeText(c: Change, name: (spId: number) => string) {
  if (c.kind === "in") return <><b className="text-lime-ink">들어옴</b> {name(c.spId)} {c.grade}강</>;
  if (c.kind === "out") return <><b className="text-warn">빠짐</b> {name(c.spId)} {c.grade}강</>;
  return <><b>{c.grade > c.from ? "강화" : "강화 내려감"}</b> {name(c.spId)} {c.from}강 → {c.grade}강</>;
}

// 줄은 formationOf와 같은 구분(공격 20~27, 공격형 미드 17~19, 미드 12~16, 수비형 미드 9~11, 수비 1~8, GK 0). 줄 안에서는 왼쪽부터.
const LINES: [number, number][] = [[20, 27], [17, 19], [12, 16], [9, 11], [1, 8], [0, 0]];
const LEFT_TO_RIGHT = [8, 7, 6, 5, 4, 3, 2, 1, 11, 10, 9, 16, 15, 14, 13, 12, 19, 18, 17, 27, 22, 26, 25, 21, 24, 20, 23, 0];

function Pitch({ starters, name, positionNames }: { starters: PlayerLine[]; name: (spId: number) => string; positionNames: Map<number, string> }) {
  return (
    <div className="bg-navy text-white p-4 space-y-4" aria-label="선발 배치">
      {LINES.map(([lo, hi]) => {
        const row = starters.filter((p) => p.position >= lo && p.position <= hi).sort((a, b) => LEFT_TO_RIGHT.indexOf(a.position) - LEFT_TO_RIGHT.indexOf(b.position));
        if (row.length === 0) return null;
        return (
          <ul key={lo} className="flex justify-around gap-2">
            {row.map((p) => (
              <li key={p.spId} className="text-center min-w-0 flex-1">
                <p className="font-bold text-lime text-[15px]">{positionNames.get(p.position) ?? p.position}</p>
                <p className="text-[15px] break-keep">{name(p.spId)}</p>
                <p className="num text-[15px] text-white/70">{p.grade}강</p>
              </li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}
