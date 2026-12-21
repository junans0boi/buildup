"use client";

import { useState } from "react";
import { MIN_SHOWN_GAMES, type Row, type Swap, type Verdict } from "@/lib/analysis/swap";
import { gradeClass } from "@/lib/player/ability";
import "./swap.css";

/** 포지션 번호 → 색 계열(Pitch.tsx posClass와 같다). 0 GK, 1~8 수비, 9~19 미드, 20~27 공격. */
const zone = (p: number) => (p === 0 ? "gk" : p <= 8 ? "df" : p <= 19 ? "mf" : "fw");
const fmt = (r: Pick<Row, "unit">, v: number | null) => (v === null ? "-" : `${v}${r.unit}`);
const VERDICT = { good: "좋아짐", same: "차이 없음", bad: "나빠짐" } as const;
const verdictText = (v: Verdict) => (v.kind === "wait" ? `${v.left}판 더` : VERDICT[v.kind]);
/** 긴 이름은 성만(칩·표처럼 좁은 곳) */
const short = (n: string) => (n.length > 6 ? n.split(" ").at(-1)! : n);

/**
 * 교체 효과(15단계 5): 자리마다 예전 선수와 지금 선수를 나란히. 결론 배지 → 큰 숫자 2개 → 좌우 막대 → 주의 칩 → 다른 자리 표.
 * 목업: .claude/mockups/position-compare.html(v2, 사용자 승인). 계산은 positionSwaps(lib/analysis/swap.ts).
 */
export function SwapEffect({ swaps, names, positionNames, games }: { swaps: Swap[]; names: Record<number, string>; positionNames: Record<number, string>; games: number }) {
  const [cur, setCur] = useState(swaps[0]?.position);
  // 경기 종류·판 수를 바꾸면 컴포넌트는 그대로 남아 예전에 고른 자리가 새 목록에 없을 수 있다 → 맨 앞 자리로
  const s = swaps.find((x) => x.position === cur) ?? swaps[0];
  if (!s) return <p className="box p-6 text-lg font-bold">최근 {games}판 동안 선발이 바뀐 자리가 없어요.</p>;
  // 표본이 적은 교체는 positionSwaps가 맨 뒤로 보낸다. 다 적으면 비교하지 않는다.
  if (swaps.every((x) => x.thin)) return <p className="box p-6 text-lg font-bold">아직 비교할 만큼 뛴 교체가 없어요. 예전·지금 선수가 각각 {MIN_SHOWN_GAMES}판 이상 뛰면 보여 드려요.</p>;
  const name = (spId: number) => names[spId] ?? `선수 ${spId}`;
  const pos = (p: number) => <span className={`pos ${zone(p)}`}>{positionNames[p] ?? p}</span>;
  const what = (x: Swap, f: (n: string) => string = (n) => n) =>
    x.kind === "grade" ? `${f(name(x.now.spId))} ${x.before.grade}강 → ${x.now.grade}강` : `${f(name(x.before.spId))} → ${f(name(x.now.spId))}`;
  const others = swaps.filter((x) => x !== s);
  const pickPos = (p: number) => setCur(p);

  return (
    <div>
      <div className="sw-pick" role="group" aria-label="비교할 자리">
        {swaps.map((x) => (
          <button key={x.position} type="button" className={`chip${x.thin ? " sw-thin" : ""}`} title={x.thin ? `${MIN_SHOWN_GAMES}판 미만이라 운이 커요` : undefined} aria-pressed={x === s} onClick={() => pickPos(x.position)}>
            {pos(x.position)}{what(x, short)}
          </button>
        ))}
      </div>

      <section className="box sw" aria-labelledby="sw-h">
        <div className="sw-top">
          <h2 id="sw-h">{pos(s.position)} {what(s)}</h2>
          <span className={`sw-badge ${s.verdict.kind}`}>{verdictText(s.verdict)}</span>
        </div>

        <dl className="sw-hero">
          <Hero label={<>{s.goal.label}{s.picked && <span className="sw-goal">목표</span>}</>} a={fmt(s.goal, s.goal.a)} b={fmt(s.goal, s.goal.b)} />
          <Hero label="팀 승률" a={fmt({ unit: "%" }, s.before.record.winRate)} b={fmt({ unit: "%" }, s.now.record.winRate)} />
        </dl>

        <div className="sw-vs" role="table" aria-label={`${name(s.before.spId)} ${s.before.grade}강과 ${name(s.now.spId)} ${s.now.grade}강 비교`}>
          <div className="sw-vs-h" role="row">
            <span className="l" role="columnheader">{short(name(s.before.spId))} <span className={`grade ${gradeClass(s.before.grade)}`}>{s.before.grade}강</span><small className="num">{s.before.games}판</small></span>
            <span role="columnheader"><span className="sr-only">지표</span></span>
            <span className="r" role="columnheader">{short(name(s.now.spId))} <span className={`grade ${gradeClass(s.now.grade)}`}>{s.now.grade}강</span><small className="num">{s.now.games}판</small></span>
          </div>
          {s.rows.filter((r) => r.a !== null || r.b !== null).map((r) => (
            <div key={r.key} className="sw-row" role="row">
              <Side r={r} side="a" />
              <span className="k" role="rowheader">{r.label}</span>
              <Side r={r} side="b" />
            </div>
          ))}
        </div>

        <ul className="sw-flags">
          {s.together.length > 0 && <li className="warn">{s.together.map((p) => positionNames[p] ?? p).join("·")}도 같은 경기에 바뀜 · 팀 기록은 섞인 값</li>}
          {s.beforeShort && <li className="warn">예전 기록이 {s.before.games}판뿐 · 더 많은 판으로 보면 정확해요</li>}
          {s.ranker !== null && <li>랭커 평균 {s.goal.label} <b className="num">{fmt(s.goal, s.ranker)}</b></li>}
          {s.verdict.kind !== "wait" && s.toSolid > 0 && <li><b className="num">{s.toSolid}판</b> 더 하면 {s.now.games + s.toSolid}판</li>}
        </ul>
      </section>

      {others.length > 0 && (
        <section className="box sw-other" aria-labelledby="sw-o-h">
          <h2 id="sw-o-h">다른 자리</h2>
          <table>
            <thead><tr><th>자리</th><th>바뀐 것</th><th>팀 승률</th><th>판정</th></tr></thead>
            <tbody>
              {others.map((x) => (
                <tr key={x.position} className={x.thin ? "sw-thin" : undefined}>
                  <td>{pos(x.position)}</td>
                  <td><button type="button" className="sw-link" onClick={() => pickPos(x.position)}>{what(x, short)}</button></td>
                  <td className="num">{fmt({ unit: "%" }, x.before.record.winRate)} → <b>{fmt({ unit: "%" }, x.now.record.winRate)}</b></td>
                  <td><span className={`sw-badge ${x.verdict.kind}`}>{verdictText(x.verdict)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

function Hero({ label, a, b }: { label: React.ReactNode; a: string; b: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd><span className="old num">{a}</span><span className="sw-to" aria-label="에서">→</span><span className="new num">{b}</span></dd>
    </div>
  );
}

function Side({ r, side }: { r: Row; side: "a" | "b" }) {
  const v = side === "a" ? r.a : r.b;
  return (
    <span className={`s ${side === "a" ? "l" : "r"}${r.better === side ? " win" : ""}`} role="cell">
      <b title={v === null ? "이 선수가 뛴 판에 이 기록이 없어요(시도 0번이거나 12월 14일 전 경기)" : undefined}>{fmt(r, v)}</b>
      <i style={{ width: `${r.width[side === "a" ? 0 : 1]}%` }} aria-hidden="true" />
    </span>
  );
}
