import Link from "next/link";
import { after, connection } from "next/server";
import { DivisionIcon } from "@/components/DivisionIcon";
import { creatorBoard, creatorChores } from "@/lib/streamer/board";
import { PLATFORMS, type Creator, type Person } from "@/lib/streamer/nexon";
import { Tabs } from "./home/Tabs";
import s from "./streamer.module.css";

// 홈 랭킹 카드 '스트리머' 탭: 넥슨 메인 '인플루언서 랭킹'(크리에이터·프로게이머). 넥슨 요청은 응답 뒤(after)에만, 처음 한 번 빼고.

const kst = (d: Date) => d.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit" });
const pct = (w: number) => `${Math.round(w * 1000) / 10}%`;
const elo = (e: number) => Math.round(e).toLocaleString("ko-KR");

function Face({ c, px }: { c: Creator; px: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return c.img ? <img className={s.face} src={c.img} alt="" width={px} height={px} /> : <span className={s.face} style={{ width: px, height: px }} />;
}

function Name({ c, p }: { c: Creator; p?: Person }) {
  return p?.nickname
    ? <Link className={s.name} href={`/record/${encodeURIComponent(p.nickname)}`} title={`${p.nickname} 전적 보기`}>{c.name}</Link>
    : <span className={s.name}>{c.name}</span>;
}

function Badges({ c, p }: { c: Creator; p?: Person }) {
  const href = c.liveUrl ?? p?.channel;
  return (
    <span className={s.badges}>
      {c.live && <span className={s.live}>방송 중</span>}
      {href
        ? <a className={`${s.pf} ${c.platform ? s[c.platform] : ""}`} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${c.name} 방송국(새 창)`}>{c.platform ? PLATFORMS[c.platform] : "방송국"} ↗</a>
        : c.platform && <span className={`${s.pf} ${s[c.platform]}`}>{PLATFORMS[c.platform]}</span>}
    </span>
  );
}

function Board({ list, people }: { list: Creator[]; people: Map<string, Person> }) {
  if (!list.length) return <div className={s.empty}><div><b>넥슨이 보여 주는 순위가 없어요</b>잠시 뒤 다시 확인해 주세요.</div></div>;
  const pod = (i: number) => {
    const c = list[i];
    if (!c) return <span key={i} />;
    const p = people.get(c.key);
    return (
      <div key={c.key} className={i === 0 ? `${s.pod} ${s.first}` : s.pod}>
        <span className={s.place}>{c.rank}</span>
        <span className={s.faceWrap}>
          <Face c={c} px={i === 0 ? 52 : 40} />
          {c.division !== null && <span className={s.tier}><DivisionIcon id={c.division} matchType={50} px={22} /></span>}
        </span>
        <Name c={c} p={p} />
        <span className={s.sub}><b className="num">{elo(c.elo)}</b>점 · 승률 {pct(c.winRate)}</span>
        <Badges c={c} p={p} />
      </div>
    );
  };
  return (
    <>
      <div className={s.podium}>{[1, 0, 2].map(pod)}</div>
      <ol className={s.rows}>
        {list.slice(3, 10).map((c) => {
          const p = people.get(c.key);
          return (
            <li key={c.key}>
              <span className={s.rk}>{c.rank}</span>
              <Face c={c} px={26} />
              {c.division !== null ? <DivisionIcon id={c.division} matchType={50} px={26} /> : <span />}
              <span className={s.who}><Name c={c} p={p} /><Badges c={c} p={p} /></span>
              <span className={s.wr}>{pct(c.winRate)}</span>
              <span className={s.pt}>{elo(c.elo)}</span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** 홈의 Suspense 안에 둔다. 이름을 누르면 닉네임을 아는 사람만 우리 전적 검색으로 간다. */
export async function StreamerTab() {
  await connection();
  let data;
  try {
    data = await creatorBoard();
  } catch {
    return <div className={s.empty}><div><b>스트리머 랭킹을 불러오지 못했어요</b>잠시 뒤 다시 해 주세요.</div></div>;
  }
  const { r, people } = data;
  after(() => creatorChores(r.ok ? r.list : null, !r.ok || "due" in r));
  if (!r.ok) return <div className={s.empty}><div><b>{r.wait ? "스트리머 랭킹을 받는 중이에요" : "스트리머 랭킹을 불러오지 못했어요"}</b>잠시 뒤 새로고침해 주세요.</div></div>;
  return (
    <>
      <Tabs label="스트리머 종류" tabs={[
        { label: "크리에이터", panel: <Board list={r.list.creator} people={people} /> },
        { label: "프로게이머", panel: <Board list={r.list.pro} people={people} /> },
      ]} />
      <p className={s.meta}>넥슨 인플루언서 랭킹 · {kst(r.fetchedAt)} 받음{r.stale && " (지난 값)"}</p>
    </>
  );
}
