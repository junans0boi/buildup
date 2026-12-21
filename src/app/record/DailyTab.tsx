"use client";

import { Fragment, useState, type CSSProperties } from "react";
import { BLOCKS, KEEP_DAYS, MIN_CELL, dailyStats, winRate, type Cell, type LogRow } from "@/lib/record/daily";

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const ROWS = [1, 2, 3, 4, 5, 6, 0]; // 월요일부터
const PERIODS = [7, 14, KEEP_DAYS];
const SHOWN_DAYS = 7;
const tone = (rate: number) => (rate < 40 ? "#6E2427" : rate < 50 ? "#3A2A35" : rate < 55 ? "#2A3445" : rate < 62 ? "#6B5420" : "#B57A1E");

/** 전적·분석 '날짜·시간대' 탭. 검색할 때마다 쌓인 match_log(최대 30일)를 화면에서 묶는다. 기간 칩은 넥슨·DB 요청 없이 자른다. */
export function DailyTab({ rows, now, label }: { rows: LogRow[]; now: number; label: string }) {
  const [days, setDays] = useState(KEEP_DAYS);
  const [more, setMore] = useState(false);
  const s = dailyStats(rows, days, now);
  if (rows.length === 0) {
    return <p className="box p-6 font-bold" role="status">아직 쌓인 기록이 없어요. 검색할 때마다 경기가 쌓이고 {KEEP_DAYS}일까지 보관해요.</p>;
  }
  const max = Math.max(1, ...s.byDay.map((x) => x.n));
  const line = s.trend.flatMap((t, i) => (t === null ? [] : [`${((i + 0.5) / days) * 100},${100 - t}`])).join(" ");
  const lbl = (c: { dow: number; block: number }) => `${DOW[c.dow]} ${BLOCKS[c.block]}시`;

  // 최근 날짜부터, 기록 없는 날은 한 줄로 묶는다
  const list: ({ gap: number } | (typeof s.byDay)[number])[] = [];
  let gap = 0;
  let shown = 0;
  for (const x of [...s.byDay].reverse()) {
    if (!more && shown >= SHOWN_DAYS) break;
    if (x.n === 0) { gap++; continue; }
    if (gap) { list.push({ gap }); gap = 0; }
    list.push(x);
    shown++;
  }
  const hasMore = !more && s.byDay.filter((x) => x.n > 0).length > SHOWN_DAYS;

  const td = (c: Cell, sum = false) => {
    const rate = winRate(c);
    if (rate === null) return <td className="zero" aria-label="기록 없음"><b>·</b></td>;
    return (
      <td className={`${c.n < MIN_CELL ? "thin" : ""}${sum ? " sum" : ""}`} style={sum ? undefined : { background: tone(rate) }} aria-label={`${c.n}판 승률 ${rate}%`}>
        <b className="num">{rate}</b><small>{c.n}판</small>
      </td>
    );
  };

  return (
    <section aria-labelledby="ds-h">
      <h2 id="ds-h" className="sr-only">날짜·시간대</h2>
      <div className="rc-ds-bar">
        <div role="group" aria-label="기간" className="flex gap-1.5">
          {PERIODS.map((n) => (
            <button key={n} type="button" className="chip" aria-pressed={days === n} onClick={() => setDays(n)}>{n}일</button>
          ))}
        </div>
        <p className="rc-ds-cover">BuildUp에 기록된 경기만 · {days}일 중 <b className="text-chalk">{s.recordedDays}일 · {s.total.n}판</b></p>
      </div>

      <div className="rc-ds-grid">
        <div className="rc-col">
          <section className="box rc-card" aria-labelledby="ds-tr-h">
            <h2 id="ds-tr-h">날짜별 판 수·승률 <small>한국 시각 · 오른쪽이 오늘</small></h2>
            <div className="p-4">
              <div className="rc-ds-chart" style={{ "--n": days } as CSSProperties} role="img" aria-label={`최근 ${days}일 날짜별 판 수와 7일 승률`}>
                {s.byDay.map((x) => x.n === 0 ? <div key={x.ago} className="col none" /> : (
                  <div key={x.ago} className="col">
                    <i className="rc-w" style={{ height: `${(x.w / max) * 100}%` }} />
                    <i className="rc-d" style={{ height: `${(x.d / max) * 100}%` }} />
                    <i className="rc-l" style={{ height: `${(x.l / max) * 100}%` }} />
                  </div>
                ))}
                <div className="g50"><span>50%</span></div>
                {line && (
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    <polyline points={line} fill="none" stroke="var(--chalk)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                  </svg>
                )}
              </div>
              <div className="rc-ds-axis" style={{ "--n": days } as CSSProperties} aria-hidden="true">
                {s.byDay.map((x) => {
                  const show = x.ago % 7 === 0;
                  return <span key={x.ago} className={show && x.ago !== 0 ? "mid" : undefined}>{show ? (x.ago === 0 ? "오늘" : `${x.month}/${x.date}`) : ""}</span>;
                })}
              </div>
              <ul className="rc-ds-legend">
                <li><i className="rc-w" />승</li><li><i className="rc-d" />무</li><li><i className="rc-l" />패</li>
                <li><i className="line" />7일 승률(점선 50%)</li><li><i className="none" />기록 없는 날</li>
              </ul>
            </div>
          </section>

          <section className="box rc-card" aria-labelledby="ds-dl-h">
            <h2 id="ds-dl-h">날짜별 기록 <small>득실은 몰수 제외</small></h2>
            <ol className="rc-ds-days">
              <li className="head"><span>날짜</span><span>판</span><span>승·무·패</span><span className="r">승률</span><span className="r">득실</span></li>
              {list.map((x, i) => "gap" in x ? (
                <li key={`g${i}`} className="gap">기록 없는 날 {x.gap}일 — 그 사이에 검색하지 않았어요</li>
              ) : (
                <li key={x.ago}>
                  <span><b>{x.ago === 0 ? "오늘" : `${x.month}월 ${x.date}일`}</b><small>{DOW[x.dow]}</small></span>
                  <span className="num">{x.n}판</span>
                  <span className="wdl" role="img" aria-label={`${x.w}승 ${x.d}무 ${x.l}패`}>
                    <i className="rc-w" style={{ width: `${(x.w / x.n) * 100}%` }} /><i className="rc-d" style={{ width: `${(x.d / x.n) * 100}%` }} /><i className="rc-l" style={{ width: `${(x.l / x.n) * 100}%` }} />
                  </span>
                  <span className="num r">{winRate(x)}%</span>
                  <span className={`num r ${x.gd > 0 ? "plus" : x.gd < 0 ? "minus" : ""}`}>{x.gd > 0 ? "+" : ""}{x.gd}</span>
                </li>
              ))}
            </ol>
            {hasMore && <button type="button" className="rc-ds-more" onClick={() => setMore(true)}>이전 날짜 더 보기</button>}
          </section>
        </div>

        <div className="rc-col content-start">
          <section className="box rc-card" aria-labelledby="ds-hm-h">
            <h2 id="ds-hm-h">요일 × 시간대 승률 <small>한국 시각 · {label} {s.total.n}판 · 칸 안 숫자는 승률(%)</small></h2>
            <div className="rc-ds-heat">
              <table>
                <colgroup><col className="w-[30px]" />{BLOCKS.map((b) => <col key={b} />)}<col className="sumcol" /></colgroup>
                <thead>
                  <tr><th />{BLOCKS.map((b) => <th key={b} scope="col"><span className="h-full">{b}시</span><span className="h-short">{b.split("–")[0]}</span></th>)}<th scope="col">전체</th></tr>
                </thead>
                <tbody>
                  {ROWS.map((d) => (
                    <tr key={d}>
                      <th scope="row" className={d === 0 || d === 6 ? "we" : undefined}>{DOW[d]}</th>
                      {s.heat[d].map((c, b) => <Fragment key={b}>{td(c)}</Fragment>)}
                      {td(s.rowSum[d], true)}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><th scope="row">전체</th>{s.colSum.map((c, b) => <Fragment key={b}>{td(c, true)}</Fragment>)}{td(s.total, true)}</tr>
                </tfoot>
              </table>
              <div className="rc-ds-scale">
                <span className="ramp">승률 낮음 {[30, 45, 52, 58, 70].map((r) => <i key={r} style={{ background: tone(r) }} />)} 높음</span>
                <span><i className="thin" /> {MIN_CELL}판 미만(믿기 어려움)</span>
              </div>
            </div>
          </section>

          <section className="box rc-card" aria-labelledby="ds-in-h">
            <h2 id="ds-in-h">한 줄로 보면</h2>
            <div className="px-4 pt-1.5 pb-2.5">
              {s.best ? (
                <>
                  <p className="rc-pill"><b>잘 될 때</b><span><b>{lbl(s.best)}</b> 승률 <b className="num">{s.best.rate}%</b> <span className="text-mute">({s.best.n}판)</span></span></p>
                  {s.worst && <p className="rc-pill"><b className="bad">조심할 때</b><span><b>{lbl(s.worst)}</b> 승률 <b className="num">{s.worst.rate}%</b> <span className="text-mute">({s.worst.n}판)</span></span></p>}
                  {s.busy && <p className="rc-pill"><b className="info">많이 할 때</b><span><b>{lbl(s.busy)}</b> {s.busy.n}판 · 승률 {s.busy.rate}%</span></p>}
                </>
              ) : (
                <p className="rc-pill">{MIN_CELL}판 넘는 칸이 아직 없어요. 검색할수록 쌓여요.</p>
              )}
            </div>
            <p className="rc-note">{MIN_CELL}판 미만인 칸은 빼고 골랐어요. 표본이 적어 운이 많이 섞여 있어요.</p>
          </section>
        </div>
      </div>
    </section>
  );
}
