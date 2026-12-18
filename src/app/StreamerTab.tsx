import Link from "next/link";
import { connection } from "next/server";
import { sharedPool } from "@/db/pool";
import { DivisionIcon } from "@/components/DivisionIcon";
import { divisionName } from "@/lib/record/division";
import { listStreamers, PLATFORMS, standings, type Standing } from "@/lib/streamer/streamer";
import s from "./streamer.module.css";

// 홈 랭킹 카드의 '스트리머' 탭 내용. official_rank 캐시만 읽고 넥슨에는 묻지 않는다(갱신은 pnpm collect:streamer).

const kst = (d: Date) => d.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
const standingText = (r: Standing) =>
  r.rank !== null ? `${r.rank.toLocaleString("ko-KR")}위` : r.division !== null ? `1만 위 밖 · ${r.manager ? "감독모드 " : ""}${divisionName(r.division)}` : "1만 위 밖";

function Icon({ r, px }: { r: Standing; px: number }) {
  return r.division === null ? <span className={s.noicon} style={{ width: px, height: px }} aria-hidden /> : <DivisionIcon id={r.division} matchType={r.manager ? 52 : 50} px={px} />;
}

function Name({ r }: { r: Standing }) {
  const label = <>{r.name} <span className={`${s.pf} ${s[r.platform]}`}>{PLATFORMS[r.platform]}</span></>;
  return r.channel ? <a className={s.name} href={r.channel} target="_blank" rel="noopener noreferrer">{label}</a> : <span className={s.name}>{label}</span>;
}

function Pod({ r }: { r: Standing }) {
  return (
    <div className={r.place === 1 ? `${s.pod} ${s.first}` : s.pod}>
      <span className={s.place}>{r.place}</span>
      <Icon r={r} px={r.place === 1 ? 52 : 40} />
      <Name r={r} />
      <span className={s.sub}>{r.nickname} · {standingText(r)}</span>
    </div>
  );
}

/** 넘긴 moreHref가 있으면 '전체 보기' 링크를 단다. 홈의 Suspense 안에 둔다. */
export async function StreamerTab({ moreHref }: { moreHref?: string } = {}) {
  await connection(); // 요청 때마다 캐시를 읽는다
  let list: Standing[];
  try {
    list = standings(await listStreamers(sharedPool()));
  } catch {
    return <div className={s.empty}><div><b>스트리머 랭킹을 불러오지 못했어요</b>잠시 뒤 다시 해 주세요.</div></div>;
  }
  if (!list.length)
    return <div className={s.empty}><div><b>스트리머 등급을 모으는 중이에요</b>하루 한 번 스트리머마다 넥슨 공식 랭킹을 확인해 여기에 줄 세워 드려요.</div></div>;

  const [a, b, c] = list;
  const at = new Date(Math.max(...list.map((r) => r.fetchedAt!.getTime())));
  return (
    <>
      <p className={s.meta}>스트리머 {list.length}명 · 넥슨 공식 랭킹 기준 · {kst(at)} 갱신</p>
      <div className={s.podium}>
        {b ? <Pod r={b} /> : <span />}
        <Pod r={a} />
        {c ? <Pod r={c} /> : <span />}
      </div>
      <ol className={s.rows}>
        {list.slice(3, 10).map((r) => (
          <li key={r.nickname}>
            <span className={s.rk}>{r.place}</span>
            <Icon r={r} px={26} />
            <Name r={r} />
            <span className={s.nick}>{r.nickname}</span>
            <span className={s.pt}>{r.rank !== null ? `${r.rank.toLocaleString("ko-KR")}위` : "1만 위 밖"}</span>
          </li>
        ))}
      </ol>
      {moreHref && <Link className={s.more} href={moreHref}>전체 보기 ›</Link>}
    </>
  );
}
