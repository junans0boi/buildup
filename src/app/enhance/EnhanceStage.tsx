"use client";

import { useEffect, useRef, useState } from "react";
import { metalOf, PlayerCard } from "@/components/PlayerCard";
import { bp } from "@/lib/format";
import { cumOvr, gradeTone, highlights, PROTECT_FROM, simulatePath, step, type EnhanceConfig } from "@/lib/enhance/model";
import { enhanceBonus } from "@/lib/player/ability";
import type { CardHit } from "./actions";

/** 화면에 보여 줄 한 번의 강화. n은 몇 번째 시도인지, skipped는 바로 앞 장면 뒤로 건너뛴 시도 수. */
type Frame = { from: number; to: number; n: number; spent: number; skipped: number };

const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
const FRAME_MS = 900;
const delta = (d: number) => (d > 0 ? `+${d}` : d < 0 ? `${d}` : "±0");

export function EnhanceStage({ start, goal, cfg, costAt, hasPrice, expected, target }: {
  /** 시세로 채우기에서 고른 강화할 선수. 없으면 빈 카드. */
  target: CardHit | null;
  start: number;
  goal: number;
  cfg: EnhanceConfig;
  costAt: (i: number) => number;
  hasPrice: boolean;
  expected: number;
}) {
  const [frame, setFrame] = useState<Frame | null>(null);
  const [cur, setCur] = useState(start);
  const [att, setAtt] = useState(0);
  const [spent, setSpent] = useState(0);
  const [summary, setSummary] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finish = useRef<() => void>(() => {});
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const show = (f: Frame) => {
    setFrame(f);
    setCur(f.to);
    setAtt(f.n);
    setSpent(f.spent);
  };

  const one = () => {
    const to = step(cur, cfg, Math.random);
    show({ from: cur, to, n: att + 1, spent: spent + costAt(cur), skipped: 0 });
    setSummary(to >= goal ? `${goal}강 도착! ${fmt(att + 1)}번 만에 성공했어요.` : null);
  };

  const auto = () => {
    const path = simulatePath(cur, goal, cfg, Math.random);
    const picks = new Set(highlights(path));
    const frames: Frame[] = [];
    let sp = spent;
    let prev = -1;
    path.from.forEach((f, i) => {
      sp += costAt(f);
      if (!picks.has(i)) return;
      frames.push({ from: f, to: path.to[i], n: att + i + 1, spent: sp, skipped: i - prev - 1 });
      prev = i;
    });
    const total = att + path.from.length;
    const reached = path.to.at(-1)! >= goal;
    const end = reached
      ? `${goal}강 도착! 모두 ${fmt(total)}번 시도${hasPrice ? `, ${bp(sp)}` : ""}. 평균 ${fmt(expected)}번보다 ${total <= expected ? "운이 좋았어요" : "운이 나빴어요"}.`
      : `${fmt(path.from.length)}번을 더 해 봤지만 ${goal}강에 못 갔어요. 이 목표는 평균 ${fmt(expected)}번이 걸려요.`;
    finish.current = () => {
      if (timer.current) clearTimeout(timer.current);
      show(frames.at(-1)!);
      setSummary(end);
      setPlaying(false);
    };
    setSummary(null);
    setPlaying(true);
    const play = (k: number) => {
      if (k >= frames.length) return finish.current();
      show(frames[k]);
      timer.current = setTimeout(() => play(k + 1), FRAME_MS);
    };
    play(0);
  };

  const reset = () => {
    if (timer.current) clearTimeout(timer.current);
    setPlaying(false);
    setFrame(null);
    setCur(start);
    setAtt(0);
    setSpent(0);
    setSummary(null);
  };

  const result = !frame ? "idle" : frame.to > frame.from ? "up" : frame.to < frame.from ? "down" : "stay";
  const title = !frame
    ? "강화 준비"
    : frame.to - frame.from === 2 ? "크리티컬! 2단계 성공" : result === "up" ? "강화 성공" : result === "down" ? "강화 실패" : "강화 실패 · 보호됨";
  const gain = cumOvr(cur) - cumOvr(start); // 시작 강화 대비 능력치 변화
  const protectedNow = cfg.protect > 0 && cur >= PROTECT_FROM;
  const done = cur >= goal;

  return (
    <section className="box overflow-hidden" aria-labelledby="h-sim">
      <div className="px-5 sm:px-6 pt-6">
        <h2 id="h-sim" className="text-[19px] font-bold">2. 직접 강화해 보기</h2>
        <p className="mt-1 text-mute">
          게임처럼 한 번씩 눌러 보거나, 목표까지 한 번에 돌려 보세요. 수천 번이 걸려도 중요한 장면 10개만 골라 보여 드려요.
        </p>
      </div>

      <div className="stage mt-4" data-result={result}>
        <div className="stage-lights" aria-hidden />
        {protectedNow && <span className="stage-chip">BP 강화 등급 보호 {cfg.protect * 100}% 적용 중</span>}
        <p key={`t${frame?.n ?? 0}`} className="stage-title" aria-live="polite">{title}</p>
        <div className="stage-floor" aria-hidden />
        <div key={`c${frame?.n ?? 0}`} className="stage-card">
          {target?.pos && target.ovr !== null ? (
            <PlayerCard size="lg" spid={target.spid} name={target.name} pos={target.pos} ovr={target.ovr + enhanceBonus(cur)} lv={cur}
              season={{ name: target.className, img: target.classImg }} />
          ) : (
            // 선수를 안 고르면(또는 능력치를 아직 모으지 않은 카드면) 같은 카드 틀에 능력치 변화만 보여 준다
            <div className={`pc lg ${metalOf(cur)}`} role="img" aria-label={`${target?.name ?? "내 선수"} ${cur}강, 능력치 ${delta(gain)}`}>
              <span className="pc-frame" />
              <span className="pc-in" />
              <span className="stage-face" />
              <span className="pc-meta"><span className="pc-ovr">{delta(gain)}</span><span className="text-[1.1em] font-bold text-mute">능력치</span></span>
              <span className="pc-name">{target?.name ?? "내 선수"}</span>
              <span className="pc-band"><span>+{cur}</span></span>
            </div>
          )}
        </div>
        <div key={`f${frame?.n ?? 0}`} className="stage-fx" aria-hidden>
          {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ "--k": i } as React.CSSProperties} />)}
        </div>
        {frame && frame.skipped > 0 && <p className="stage-skip">앞 장면 뒤로 시도 {fmt(frame.skipped)}번은 건너뛰었어요</p>}
        <dl className="stage-bar">
          <div><dt>강화 등급</dt><dd><span className={`grade ${gradeTone(cur)}`}>{cur}</span> {frame && <em data-d={Math.sign(frame.to - frame.from)}>{delta(frame.to - frame.from)}</em>}</dd></div>
          <div><dt>능력치</dt><dd className="num">{delta(gain)} {frame && <em data-d={Math.sign(frame.to - frame.from)}>{delta(cumOvr(frame.to) - cumOvr(frame.from))}</em>}</dd></div>
          <div><dt>시도</dt><dd className="num">{fmt(att)}번째</dd></div>
          {hasPrice && <div><dt>쓴 돈</dt><dd className="num">{bp(spent)}</dd></div>}
        </dl>
      </div>

      <div className="px-5 sm:px-6 py-5">
        <p className="font-semibold min-h-[1.5em]" aria-live="polite">
          {summary ?? (playing ? "강화 중… 중요한 장면만 보여 드려요." : frame ? `${fmt(att)}번째 시도: ${frame.from}강 → ${frame.to}강` : `${start}강에서 ${goal}강을 노려요.`)}
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          {playing ? (
            <button className="btn pri" onClick={() => finish.current()}>결과 바로 보기</button>
          ) : (
            <>
              <button className="btn pri disabled:opacity-40 disabled:cursor-not-allowed" disabled={done} onClick={auto}>목표까지 강화</button>
              <button className="btn ghost disabled:opacity-40 disabled:cursor-not-allowed" disabled={done} onClick={one}>1번만 강화</button>
            </>
          )}
          <button className="min-h-11 px-3 text-mute font-semibold underline underline-offset-4 hover:text-chalk" onClick={reset}>처음으로</button>
        </div>
      </div>
    </section>
  );
}
