"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DivisionIcon } from "@/components/DivisionIcon";
import { bigNum } from "@/lib/format";
import { MAX_CLUBS, type ClubSummary } from "@/lib/home/club";
import { divisionName } from "@/lib/record/division";
import { refreshClub } from "../clubs/actions";
import { NickSearch } from "../NickSearch";
import s from "../home.module.css";

export interface ClubView { id: number; nickname: string; summary: ClubSummary | null; summaryAt: string | null }

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  return m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 48 * 60 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`;
};
const STREAK = { w: "연승", d: "연속 무승부", l: "연패" } as const;

/** 로그인 후 히어로: 등록한 구단 탭과 저장된 요약. 넥슨에는 '새로 받기'를 눌렀을 때만 묻는다. */
export function MyClub({ clubs }: { clubs: ClubView[] }) {
  const [on, setOn] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const club = clubs[Math.min(on, clubs.length - 1)];
  const nick = club && encodeURIComponent(club.nickname);
  return (
    <div className={s.me}>
      <div className={s.meTop}>
        <p className={s.eyebrow}>어서 오세요, 구단주님</p>
        {club && (
          <span className={s.meTime} role="status">
            {pending ? "넥슨에서 받는 중… (최대 20초쯤)" : msg ?? (club.summaryAt ? `${ago(club.summaryAt)} 기준` : "아직 받은 기록이 없어요")}
            {" · "}
            <button type="button" disabled={pending} onClick={() => start(async () => {
              const r = await refreshClub(club.id);
              setMsg(r.error ?? r.done ?? null);
              router.refresh();
            })}>새로 받기</button>
          </span>
        )}
      </div>
      <div className={s.acct} role="tablist" aria-label="내 구단">
        {clubs.map((c, i) => (
          <button key={c.id} type="button" role="tab" aria-selected={c === club} onClick={() => { setOn(i); setMsg(null); }}>
            {c.nickname}{i > 0 && <small>부계정</small>}
          </button>
        ))}
        {clubs.length < MAX_CLUBS && <Link className={s.add} href="/clubs">+ 구단 등록</Link>}
        {clubs.length > 0 && <Link className={s.manage} href="/clubs">관리</Link>}
      </div>
      {club ? <Summary s0={club.summary} nick={nick} /> : (
        <div className={s.tile}>
          <p className="font-bold">아직 등록한 구단이 없어요.</p>
          <p className="mute mt-1">내 구단주명을 등록하면 지금 등급, 최근 20경기, 지금 쓰는 스쿼드를 여기서 바로 봐요.</p>
          <Link href="/clubs" className="btn pri mt-3">구단 등록하기</Link>
        </div>
      )}
      <NickSearch className={s.meSearch} />
    </div>
  );
}

function Summary({ s0, nick }: { s0: ClubSummary | null; nick: string }) {
  if (!s0) return <div className={s.tile}><p className="mute">기록을 아직 받지 못했어요. 위의 ‘새로 받기’를 눌러 주세요.</p></div>;
  const { rank, form, squad, weak } = s0;
  const games = form ? form.win + form.draw + form.lose : 0;
  return (
    <div className={s.meGrid}>
      <div className={s.tile}>
        <h3>지금 등급</h3>
        <div className={s.divRow}>
          <span className={s.md}>공식경기</span>
          {rank.official?.division != null ? <><DivisionIcon id={rank.official.division} matchType={50} px={30} /><b>{divisionName(rank.official.division)}</b></> : <b className="mute">확인 못 함</b>}
          <span className={s.rk}>{rank.official ? (rank.official.rank ? `${rank.official.rank.toLocaleString("ko-KR")}위` : "1만 위 밖") : ""}</span>
        </div>
        <div className={s.divRow}>
          <span className={s.md}>감독모드</span>
          {rank.manager ? <><DivisionIcon id={rank.manager.division} matchType={52} px={30} /><b>{divisionName(rank.manager.division)}</b></> : <b className="mute">기록 없음</b>}
          <span className={s.rk}>{rank.manager && !rank.manager.now ? "역대 최고" : ""}</span>
        </div>
      </div>
      <div className={s.tile}>
        <h3>최근 {games || 20}경기 · 공식경기</h3>
        {form ? (
          <>
            <div className={s.wr}><b className={s.big}>{Math.round((form.win / games) * 100)}%</b><span>{form.win}승 {form.draw}무 {form.lose}패</span></div>
            <div className={s.strip} aria-label={`왼쪽이 최근. ${form.strip.map((m) => (m === "w" ? "승" : m === "d" ? "무" : "패")).join(" ")}`}>
              {form.strip.map((m, i) => <i key={i} className={s[m]} />)}
            </div>
            <p className={s.streak}>{form.streak ? <>지금 <b className={form.streak.mark === "w" ? s.good : undefined}>{form.streak.n}{STREAK[form.streak.mark]}</b> 중</> : "왼쪽이 최근 경기예요"}</p>
          </>
        ) : <p className="mute">최근 공식경기 기록이 없어요.</p>}
      </div>
      <div className={s.tile}>
        <h3>지금 쓰는 스쿼드</h3>
        {squad ? (
          <div className={s.sq}>
            <div><small>포메이션</small><b className="num">{squad.formation ?? "–"}</b></div>
            <div><small>구단 가치</small><b className="num" title={squad.priced < squad.total ? `오늘 시세를 받아 둔 ${squad.priced}명만 더했어요` : undefined}>{squad.value === null ? "–" : bigNum(squad.value)}{squad.value !== null && squad.priced < squad.total && "+"}</b></div>
            <div><small>평균 OVR</small><b className="num">{squad.avgOvr ?? "–"}</b></div>
            <div><small>급여</small><b className="num">{squad.pay ?? "–"}</b></div>
          </div>
        ) : <p className="mute">선발 기록이 없어요.</p>}
      </div>
      <div className={`${s.tile} ${s.links}`}>
        <h3>바로 가기</h3>
        <div className={s.sq}>
          <Link href={`/record/${nick}`}>전적·분석 ›</Link>
          <Link href={`/record/${nick}#games`}>최근 경기 ›</Link>
          <Link href={`/analysis/${nick}/history`}>스쿼드 히스토리 ›</Link>
        </div>
      </div>
      <div className={`${s.tile} ${s.tip}`}>
        <p>{weak ? weak.headline : "아직 뚜렷한 약점을 찾지 못했어요"}<small>{weak ? `최근 공식경기 기준 · ${weak.tip}` : "공식경기를 5판 넘게 하면 같은 경기 상대들과 비교해 드려요"}</small></p>
        <Link href={`/record/${nick}#fix`}>약점 진단 보기</Link>
      </div>
    </div>
  );
}
