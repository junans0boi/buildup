import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createPool } from "@/db/pool";
import { PlayerCard } from "@/components/PlayerCard";
import { Term } from "@/components/Term";
import { classAbbr } from "@/lib/player/season";
import { listRankerStats, type TierRow } from "@/lib/tier/queries";
import { GROUPS, rankRows, SCORE, type GroupKey, type Ranked } from "@/lib/tier/tier";
import { NickSearch } from "./NickSearch";
import s from "./home.module.css";

const ICON = {
  player: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6" /></>,
  squad: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 12h18" /><circle cx="12" cy="12" r="3" /></>,
  tier: <path d="M5 20V10M12 20V4M19 20v-7" />,
  record: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  analysis: <path d="M4 19h16M7 15l3-4 3 2 4-6" />,
  enhance: <path d="M12 3v18M6 9l6-6 6 6" />,
  fun: <><circle cx="12" cy="12" r="9" /><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" /></>,
  community: <path d="M4 5h16v11H9l-5 4z" />,
  shop: <><circle cx="12" cy="12" r="8" /><path d="M12 7v10M9 10h4.5a1.5 1.5 0 0 1 0 3H10" /></>,
};
// 개편 전 홈 바로가기 8개 + 스쿼드메이커. 이름은 헤더 메뉴와 같게 둔다.
const SHORTCUTS = [
  { href: "/player", icon: ICON.player, title: "선수 검색", desc: "이름이나 시즌으로 카드를 찾고 포지션별 OVR을 봐요" },
  { href: "/squad", icon: ICON.squad, title: "스쿼드메이커", desc: "급여 315 안에서 11명 짜기" },
  { href: "/record", icon: ICON.record, title: "전적 검색", desc: "최근 경기와 슛 위치를 봐요" },
  { href: "/analysis", icon: ICON.analysis, title: "플레이 분석", desc: "내 약점과 고치는 법을 알려 줘요" },
  { href: "/tier", icon: ICON.tier, title: "선수 티어", desc: "랭커가 쓴 카드의 경기 기록" },
  { href: "/enhance", icon: ICON.enhance, title: "육성 계산기", desc: "강화 확률과 드는 BP를 계산해요" },
  { href: "/shop", icon: ICON.shop, title: "현질 계산", desc: "상품마다 기댓값을 비교해요" },
  { href: "/fun", icon: ICON.fun, title: "재미", desc: "상점 연습실과 미니게임" },
  { href: "/community", icon: ICON.community, title: "커뮤니티", desc: "스쿼드를 공유하고 물어봐요" },
];

const TOP_GROUPS: GroupKey[] = ["fw", "mf", "df"]; // 골키퍼는 점수 기준이 없어 뺀다(tier.ts SCORE.gk)
/** 아래 줄에 보일 세부 포지션. 좌우 중앙(LCB·RCB 등)은 줄이 길어져 뺀다. */
const ROW_POS = ["ST", "LW", "RW", "CAM", "CM", "CDM", "CB", "LB", "RB"];
const kst = (d: Date) => d.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

type Top = TierRow & Ranked & { g: GroupKey; ovr: number; pay: number | null };

/** 카드 앞면에 쓸 1강 OVR·급여(데이터센터 수집값). 없는 카드는 카드로 그리지 않는다. */
async function cardInfo(spids: number[]) {
  const pool = createPool();
  try {
    const r = await pool.query<{ spid: number; pay: number | null; position_ovr: Record<string, number> | null }>(
      "select spid, pay, position_ovr from datacenter_player where spid = any($1::int[])",
      [spids],
    );
    return new Map(r.rows.map((x) => [x.spid, x]));
  } finally {
    await pool.end();
  }
}

async function loadTops() {
  const data = await Promise.all(TOP_GROUPS.map(async (g) => ({ g, d: await listRankerStats(g) })));
  const ranked = data.map(({ g, d }) => ({ g, rows: rankRows(d.rows, g).filter((r) => !r.few) }));
  const groupTop = ranked.map(({ g, rows }) => rows[0] && { ...rows[0], g }).filter((x) => x);
  const posTop = ROW_POS.flatMap((pos) => {
    for (const { g, rows } of ranked) {
      const r = rows.find((x) => x.positionName === pos);
      if (r) return [{ ...r, g }];
    }
    return [];
  });
  const info = await cardInfo([...new Set([...groupTop, ...posTop].map((r) => r.spid))]);
  const withCard = (r: TierRow & Ranked & { g: GroupKey }): Top[] => {
    const i = info.get(r.spid);
    const ovr = i?.position_ovr?.[r.positionName];
    return typeof ovr === "number" ? [{ ...r, ovr, pay: i?.pay ?? null }] : [];
  };
  return { groupTop: groupTop.flatMap(withCard), posTop: posTop.flatMap(withCard), at: data[0]?.d.collectedAt ?? null };
}

const card = (t: Top, className = "") => (
  <PlayerCard key={`${t.spid}-${t.positionName}`} spid={t.spid} name={t.name} pos={t.positionName} ovr={t.ovr} pay={t.pay}
    season={{ name: t.className, img: t.classImg }} href={`/player/${t.spid}`} className={className} />
);

async function Tops() {
  await connection(); // 요청 때마다 DB를 읽는다
  let tops;
  try {
    tops = await loadTops();
  } catch {
    return <><p className="mt-10 mute">랭커 기록을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.</p><Shortcuts /></>;
  }
  const { groupTop, posTop, at } = tops;
  if (!groupTop.length) return <><p className="mt-10 mute">아직 모은 랭커 기록이 없어요. 모이면 여기에 카드가 나와요.</p><Shortcuts /></>;
  // 가운데(두 번째)에 가장 앞 그룹 1위를 둔다.
  const fan = groupTop.length === 3 ? [groupTop[1], groupTop[0], groupTop[2]] : groupTop;
  return (
    <>
      <div className={s.fanwrap}>
        <div>
          <h2>랭커 경기에서 가장 잘한 카드</h2>
          <p className="mute">
            공식경기 랭커가 쓴 카드를 공격수·미드필더·수비수로 나눠, 최근 20경기 평균 기록이 가장 좋은 한 장씩 골랐어요. 빌드업 비공식 기준이에요.
          </p>
          <ol className={s.fanlist}>
            {groupTop.map((t) => (
              <li key={t.g}>
                <span>
                  <Link href={`/player/${t.spid}`} className="font-bold underline-offset-4 hover:underline">{t.name}</Link>{" "}
                  <span className="mute">{classAbbr(t.className)}, {t.positionName} · {GROUPS[t.g].label} 1위</span>
                </span>
                <span className="text-right"><b className="num">{t.score?.toFixed(2)}</b> <span className="mute">{SCORE[t.g]!.label}</span></span>
              </li>
            ))}
          </ol>
          <p className="mute">
            한 경기 평균이에요.{at && <> 갱신 <span className="num">{kst(new Date(at))}</span>.</>}{" "}
            <Link href="/tier" className="inline-flex items-center min-h-11 font-semibold text-amber underline underline-offset-4">티어 전체 보기</Link>
          </p>
        </div>
        <div className={s.fan} role="group" aria-label={`랭커 경기에서 가장 잘한 카드 ${fan.length}장`}>
          {fan.map((t) => card(t))}
        </div>
      </div>
      <Shortcuts />
      <div className={s.secthead}>
        <h2>포지션별 1위</h2>
        <Link href="/tier">티어 전체 보기</Link>
      </div>
      <p className="mute">포지션마다 랭커 경기 기록이 가장 좋은 카드예요. 누르면 선수 정보로 가요. 카드의 OVR은 1강 기준이에요.</p>
      {posTop.length ? (
        <div className={s.rowScroll}>
          {posTop.map((t) => (
            <div key={t.positionName} className={s.top1}>
              {card(t)}
              <p><b>{t.positionName}</b> 1위, {GROUPS[t.g].label} 점수 <span className="num text-chalk">{t.score?.toFixed(2)}</span></p>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 mute">포지션별 기록이 아직 없어요.</p>
      )}
    </>
  );
}

function Shortcuts() {
  return (
    <nav aria-label="기능 바로가기">
      <ul className={s.shortcuts}>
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
  );
}

export default function Home() {
  return (
    <main className="max-w-page mx-auto px-4 sm:px-5 w-full">
      <section className={s.hero} aria-labelledby="h-home">
        <div className={s.pitch} aria-hidden="true">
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
                <circle cx="340" cy="112" r="5" fill="rgba(242,245,247,.62)" />
                <circle cx="340" cy="938" r="5" fill="rgba(242,245,247,.62)" />
              </g>
            </svg>
          </div>
          {[s.lampL, s.lampR].map((c) => (
            <div key={c} className={`${s.lamps} ${c}`}>{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>
          ))}
        </div>
        <div className={s.copy}>
          <p className="font-bold text-amber">FC온라인을 막 시작한 구단주를 위한 도우미</p>
          <h1 id="h-home" className="mt-2">닉네임 하나면<br /><em>지난 경기</em>부터 짚어 드려요</h1>
          <NickSearch className={s.form} />
          <p className={s.hint}>공식경기 1:1 기록을 넥슨 공개 데이터로 불러와요. 로그인은 필요 없어요.</p>
          <p className={s.hint}>
            <Term name="OVR" />, <Term name="강화" />, <Term name="팀컬러" />처럼 밑줄 친 말은 눌러 보면 뜻이 나와요.
            {" "}선수를 찾고 있나요? <Link href="/player" className="underline underline-offset-4 hover:text-chalk">선수 이름으로 찾기</Link>
          </p>
        </div>
      </section>

      <Suspense fallback={<><p className="mt-10 mute">랭커 카드를 불러오는 중…</p><Shortcuts /></>}>
        <Tops />
      </Suspense>

      {/* 팁 근거: src/lib/squad/setup.ts unlock11(사용자 확인 2026-12-10). 목업의 "5·8·11강" 문구와 달라 바꿈 */}
      <div className={`box ${s.tip}`}>
        <div className={s.clock}>오늘의 팁<b>TIP</b></div>
        <div>
          <h3>10강과 11강은 쓸 수 있는 칸이 달라요</h3>
          <p className="mute">11강부터 훈련코치 한 칸과 신규특성, 일반 특성 칸이 열려요. 10강에서 멈추면 이 칸들은 비어 있어요.</p>
        </div>
      </div>
    </main>
  );
}
