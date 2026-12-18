import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { authReady, currentMember } from "@/auth";
import { bigNum } from "@/lib/format";
import { listClubs } from "@/lib/home/queries";
import type { ClubSummary } from "@/lib/home/club";
import { formationShare, hotPosts, rankerToday, rankTop, type BestAt, type HotCard } from "@/lib/home/today";
import { playerImageUrl } from "@/lib/player/search";
import { divisionIcon, divisionName } from "@/lib/record/division";
import type { RankMode } from "@/lib/rank/top";
import { MyClub, type ClubView } from "./home/MyClub";
import { NEWS, SEASON_ENDS } from "./home/news";
import { Tabs } from "./home/Tabs";
import { NickSearch } from "./NickSearch";
import { StreamerTab } from "./StreamerTab";
import s from "./home.module.css";

const SHORTCUTS = [
  { href: "/player", title: "선수 검색", desc: "능력치·시세", icon: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></> },
  { href: "/squad", title: "스쿼드메이커", desc: "내 팀 짜 보기", icon: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 12h18M12 3v18" /></> },
  { href: "/record", title: "전적·분석", desc: "약점 진단", icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /> },
  { href: "/tier", title: "선수 티어", desc: "랭커가 쓰는 카드", icon: <path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z" /> },
  { href: "/enhance", title: "육성 계산기", desc: "강화 비용", icon: <path d="M12 20V8M6 14l6-6 6 6M5 4h14" /> },
  { href: "/shop", title: "현질 계산", desc: "팩 효율", icon: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M7 15h4" /></> },
  { href: "/fun", title: "재미", desc: "미니게임", icon: <><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01M8.5 15a4 4 0 0 0 7 0" /></> },
  { href: "/community", title: "커뮤니티", desc: "질문·스쿼드 평가", icon: <path d="M4 5h16v11H9l-5 4z" /> },
];

const POS_CLASS = { fw: s.fw, mf: s.mf, df: s.df, gk: s.gk } as const;
const kstDay = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
const dday = (end: string) => Math.max(0, Math.round((Date.parse(end) - Date.parse(kstDay(Date.now()))) / 86_400_000));

export default function Home() {
  return (
    <main className="max-w-page mx-auto px-4 sm:px-5 w-full">
      <section className={s.hero} aria-label="첫 화면">
        <Stadium />
        <Suspense fallback={<div className={s.heroHold} />}>
          <HeroBody />
        </Suspense>
      </section>

      <nav aria-label="기능 바로가기">
        <ul className={s.short}>
          {SHORTCUTS.map((x) => (
            <li key={x.href}>
              <Link href={x.href}>
                <svg viewBox="0 0 24 24" aria-hidden="true">{x.icon}</svg>
                <b>{x.title}</b>
                <span>{x.desc}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <h2 className={s.band}>오늘의 FC온라인</h2>
      <div className={s.grid}>
        <section className={s.card} aria-labelledby="h-rank">
          <Suspense fallback={<CardHold id="h-rank" title="랭킹" />}>
            <RankCard />
          </Suspense>
        </section>
        <section className={s.card} aria-labelledby="h-today">
          <Suspense fallback={<CardHold id="h-today" title="랭커들은 지금 이렇게 해요" />}>
            <TodayCard />
          </Suspense>
        </section>
      </div>

      <div className={`${s.grid} ${s.news}`}>
        <section className={s.card} aria-labelledby="h-board">
          <div className={s.cardHead}><h2 id="h-board">커뮤니티 인기글</h2><Link className={s.more} href="/community">더 보기 ›</Link></div>
          <Suspense fallback={<p className="mute">불러오는 중…</p>}>
            <Posts />
          </Suspense>
        </section>
        <section className={s.card} aria-labelledby="h-new">
          <div className={s.cardHead}><h2 id="h-new">빌드업 새 기능</h2></div>
          <ul className={s.posts}>
            {NEWS.map((n) => (
              <li key={n.text}><span className={`${s.date} num`}>{n.date}</span>{n.href ? <Link href={n.href}>{n.text}</Link> : <span>{n.text}</span>}</li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

function Stadium() {
  return (
    <div className={s.stadium} aria-hidden="true">
      <div className={s.turf}>
        {/* 경기장 라인 68 x 105 m를 10배 */}
        <svg viewBox="0 0 680 1050" preserveAspectRatio="none">
          <g fill="none" stroke="rgba(242,245,247,.62)" strokeWidth="4">
            <rect x="2" y="2" width="676" height="1046" />
            <path d="M2 525h676" />
            <circle cx="340" cy="525" r="91.5" />
            <circle cx="340" cy="525" r="5" fill="rgba(242,245,247,.62)" />
            <rect x="138.5" y="2" width="403" height="165" />
            <rect x="248.5" y="2" width="183" height="55" />
            <path d="M267 167a91.5 91.5 0 0 0 146 0" />
            <rect x="138.5" y="883" width="403" height="165" />
            <rect x="248.5" y="993" width="183" height="55" />
            <path d="M267 883a91.5 91.5 0 0 1 146 0" />
          </g>
        </svg>
      </div>
      {[s.lampL, s.lampR].map((c) => (
        <div key={c} className={`${s.lamps} ${c}`}>{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>
      ))}
    </div>
  );
}

/** 로그인했으면 '내 구단', 아니면 큰 닉네임 검색. */
async function HeroBody() {
  await connection(); // 로그인 확인은 요청 때만
  const member = await currentMember();
  if (member) {
    const clubs = await listClubs(member.id).catch(() => null);
    if (clubs) {
      const view: ClubView[] = clubs.map((c) => ({ id: c.id, nickname: c.nickname, summary: c.summary, summaryAt: c.summaryAt ? new Date(c.summaryAt).toISOString() : null }));
      return <MyClub clubs={view} />;
    }
  }
  const d = dday(SEASON_ENDS);
  return (
    <div className={s.copy}>
      <p className={s.eyebrow}>FC온라인을 막 시작한 구단주를 위한 도우미</p>
      <h1>닉네임 하나면<br /><em>지난 경기</em>부터 짚어 드려요</h1>
      <div className={s.heroSearch}><NickSearch big recent className={s.form} /></div>
      <div className={s.season} aria-label="시즌 종료까지">
        <span>공식경기 시즌 끝까지 <b className="num">D-{d}</b></span>
        <span>감독모드 시즌 끝까지 <b className="num">D-{d}</b></span>
      </div>
      {authReady && <p className={s.login}><Link href="/clubs">로그인하고 내 구단을 등록하면</Link> 등급·최근 경기·스쿼드를 여기서 바로 봐요.</p>}
    </div>
  );
}

function CardHold({ id, title }: { id: string; title: string }) {
  return (
    <>
      <div className={s.cardHead}><h2 id={id}>{title}</h2></div>
      <div className={s.empty}><p>불러오는 중…</p></div>
    </>
  );
}

const Soon = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className={s.empty}><div><b>{title}</b>{children}</div></div>
);

/** 로그인한 사람의 첫 구단 요약(랭킹 카드 '내 순위'). */
async function myFirstClub(): Promise<{ nickname: string; summary: ClubSummary | null } | null | "out"> {
  const member = await currentMember();
  if (!member) return "out";
  const c = (await listClubs(member.id).catch(() => []))[0];
  return c ? { nickname: c.nickname, summary: c.summary } : null;
}

async function RankCard() {
  await connection();
  const [one, man, mine] = await Promise.all([rankTop("1vs1"), rankTop("manager"), myFirstClub()]);
  const asOf = (one.ok ? one.page.asOf : man.ok ? man.page.asOf : null)?.slice(11);
  return (
    <>
      <div className={s.cardHead}>
        <h2 id="h-rank">랭킹</h2>
        <span className={s.meta}>넥슨 공식 랭킹{asOf && ` · ${asOf} 기준`}</span>
      </div>
      <Tabs label="랭킹 종류" tabs={[
        { label: "공식경기", panel: <RankPanel r={one} mode="1vs1" mine={mine} /> },
        { label: "감독모드", panel: <RankPanel r={man} mode="manager" mine={mine} /> },
        { label: "스트리머", panel: <Suspense fallback={<Soon title="스트리머 랭킹을 불러오는 중이에요">잠시만 기다려 주세요.</Soon>}><StreamerTab /></Suspense> },
      ]} />
      <a className={s.moreEnd} href="https://fconline.nexon.com/datacenter/rank" target="_blank" rel="noreferrer">넥슨 랭킹 전체 보기 ›</a>
    </>
  );
}

function RankPanel({ r, mode, mine }: { r: Awaited<ReturnType<typeof rankTop>>; mode: RankMode; mine: Awaited<ReturnType<typeof myFirstClub>> }) {
  if (!r.ok) return <Soon title={r.wait ? "랭킹을 받는 중이에요" : "랭킹을 불러오지 못했어요"}>잠시 뒤 새로고침해 주세요.</Soon>;
  const mt = mode === "manager" ? 52 : 50;
  const rows = r.page.rows.slice(0, 10);
  const icon = (div: number | null) => {
    const src = div === null ? null : divisionIcon(div, mt);
    // eslint-disable-next-line @next/next/no-img-element
    return src ? <img src={src} alt={divisionName(div!)} width={40} height={40} /> : <span />;
  };
  const pod = (i: number) => rows[i] && (
    <div key={i} className={`${s.pod} ${i === 0 ? s.first : ""}`}>
      <span className={s.place}>{i + 1}</span>
      {icon(rows[i].division)}
      <Link className={s.nick} href={`/record/${encodeURIComponent(rows[i].nickname)}`}>{rows[i].nickname}</Link>
      <span className={s.sub}><b className="num">{Math.round(rows[i].points).toLocaleString("ko-KR")}</b>점{rows[i].winRate !== null && ` · 승률 ${rows[i].winRate}%`}</span>
    </div>
  );
  return (
    <>
      <div className={s.podium}>{[1, 0, 2].map(pod)}</div>
      <ol className={s.rows} start={4}>
        {rows.slice(3).map((x) => (
          <li key={x.rank}>
            <span className={s.rk}>{x.rank}</span>
            {icon(x.division)}
            <Link className={s.nick} href={`/record/${encodeURIComponent(x.nickname)}`}>{x.nickname}</Link>
            <span className={s.wr}>{x.winRate !== null && `${x.winRate}%`}</span>
            <span className={`${s.pt} num`}>{Math.round(x.points).toLocaleString("ko-KR")}</span>
          </li>
        ))}
      </ol>
      <MineRow mine={mine} mode={mode} />
      {r.stale && <p className={s.note}>넥슨에서 새로 받지 못해 지난번에 받은 랭킹이에요.</p>}
    </>
  );
}

function MineRow({ mine, mode }: { mine: Awaited<ReturnType<typeof myFirstClub>>; mode: RankMode }) {
  if (mine === "out" || mine === null)
    return <div className={s.mine}><span>내 순위</span><Link href="/clubs">{mine === "out" ? "로그인하고 구단 등록하기 ›" : "구단 등록하기 ›"}</Link></div>;
  const rk = mine.summary?.rank;
  let text = "아직 모름";
  if (mode === "1vs1" && rk?.official) text = `${rk.official.rank ? `${rk.official.rank.toLocaleString("ko-KR")}위` : "1만 위 밖"}${rk.official.division !== null ? ` · ${divisionName(rk.official.division)}` : ""}`;
  if (mode === "manager" && rk?.manager) text = `${divisionName(rk.manager.division)}${rk.manager.now ? "" : " (역대 최고)"}`;
  return <div className={s.mine}><span>내 순위 · {mine.nickname}</span><b>{text}</b></div>;
}

async function TodayCard() {
  await connection();
  const modes = [50, 52] as const;
  const data = await Promise.all(modes.map(async (mt) => {
    const [{ cards, best }, top] = await Promise.all([rankerToday(mt).catch(() => ({ cards: [], best: [] })), rankTop(mt === 52 ? "manager" : "1vs1")]);
    return { mt, cards, best, forms: top.ok ? formationShare(top.page.rows.map((x) => x.formation)) : [], n: top.ok ? top.page.rows.length : 0 };
  }));
  return (
    <>
      <div className={s.cardHead}>
        <h2 id="h-today">랭커들은 지금 이렇게 해요</h2>
        <span className={s.meta}>랭커 경기 기록 · 매일 갱신</span>
      </div>
      <Tabs label="경기 종류" tabs={data.map((d) => ({ label: d.mt === 52 ? "감독모드" : "공식경기", panel: <TodayPanel {...d} /> }))} />
    </>
  );
}

function TodayPanel({ mt, cards, best, forms, n }: { mt: 50 | 52; cards: HotCard[]; best: BestAt[]; forms: { name: string; pct: number }[]; n: number }) {
  const max = Math.max(1, ...forms.map((f) => f.pct));
  return (
    <>
      <h3 className={s.secTitle}>많이 쓰는 카드 <span>랭커 기록이 많이 쌓인 순</span></h3>
      {cards.length ? (
        <div className={s.cards}>
          {cards.map((c) => (
            <Link key={c.spid} className={s.pc} href={`/player/${c.spid}`}>
              <span className={s.top}><span className={`${s.pos} ${c.group ? POS_CLASS[c.group] : ""}`}>{c.pos}</span><span className={s.ovr}>{c.ovr ?? ""}</span></span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={s.face} src={playerImageUrl(c.spid)} alt="" loading="lazy" />
              <span className={s.nm}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {c.classImg && <img className={s.cls} src={c.classImg} alt={c.className ?? ""} />}
                <span>{c.name}</span>
              </span>
              <span className={s.use}>랭커 {c.games}경기</span>
              <span className={s.price}>{c.price === null ? "시세 –" : bigNum(c.price)}</span>
            </Link>
          ))}
        </div>
      ) : <Soon title={mt === 52 ? "감독모드 랭커 기록은 준비 중이에요" : "아직 모은 랭커 기록이 없어요"}>기록이 모이면 여기에 카드가 나와요.</Soon>}
      <div className={s.split}>
        <div>
          <h3 className={s.secTitle}>많이 쓰는 포메이션 <span>랭킹 상위 {n}명</span></h3>
          {forms.length ? (
            <ul className={s.bars}>
              {forms.map((f) => <li key={f.name}><span className="num">{f.name}</span><span className={s.bar}><i style={{ width: `${(f.pct / max) * 100}%` }} /></span><span className="num">{f.pct}%</span></li>)}
            </ul>
          ) : <p className="mute">랭킹을 받으면 보여 드려요.</p>}
        </div>
        <div>
          <h3 className={s.secTitle}>포지션별 1위 <Link className={s.more} href="/tier">선수 티어 ›</Link></h3>
          {best.length ? (
            <ul className={s.best}>
              {best.map((b) => <li key={b.pos}><span className={`${s.pos} ${POS_CLASS[b.group]}`}>{b.pos}</span><Link className={s.nm} href={`/player/${b.spid}`}>{b.name}</Link><span className={s.val}>{b.label} {b.score.toFixed(2)}</span></li>)}
            </ul>
          ) : <p className="mute">{mt === 52 ? "감독모드 랭커 기록은 준비 중이에요." : "기록이 모이면 보여 드려요."}</p>}
        </div>
      </div>
    </>
  );
}

async function Posts() {
  await connection();
  const posts = await hotPosts().catch(() => null);
  if (!posts) return <p className="mute">글을 불러오지 못했어요.</p>;
  if (!posts.length) return <p className="mute">최근 30일 글이 아직 없어요. <Link className="underline" href="/community">첫 글 쓰기</Link></p>;
  return (
    <ul className={s.posts}>
      {posts.map((p) => (
        <li key={p.id}>
          <span className={s.tag}>{p.formation ? "스쿼드" : "자유"}</span>
          <Link href={`/community/${p.id}`}>{p.title}</Link>
          {p.comments > 0 && <span className={s.cm} aria-label={`댓글 ${p.comments}개`}>{p.comments}</span>}
        </li>
      ))}
    </ul>
  );
}
