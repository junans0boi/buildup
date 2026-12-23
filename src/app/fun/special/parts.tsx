import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { SeasonPhoto } from "@/components/PlayerCard";
import { bigNum } from "@/lib/format";
import { gotName, offersNow, type Got, type luckOf, type Offer } from "@/lib/fun/special";
import { ItemImg, type ItemKind } from "./Art";
import type { Stage } from "./stage";
import s from "./special.module.css";

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");
export const tint = (color: string) => ({ "--g": color }) as CSSProperties;
export const fmt = (n: number) => Math.round(n).toLocaleString("ko-KR");
type Luck = ReturnType<typeof luckOf> | null;

/** 맨 위 숫자 네 칸 */
export function Stats({ fc, items, luck }: { fc: number; items: { name: string; value: string; small?: string }[]; luck: Luck }) {
  return (
    <dl className={s.stats}>
      <div><dt>쓴 가짜 FC</dt><dd>{fmt(fc)}</dd></div>
      {items.map((x) => <div key={x.name}><dt>{x.name}</dt><dd>{x.value}{x.small && <small>{x.small}</small>}</dd></div>)}
      <div><dt>내 운</dt><dd className={cx(luck && luck.percent <= 40 && s.good, luck && luck.percent > 60 && s.bad)}>{luck ? `상위 ${luck.percent}%` : "-"}</dd></div>
    </dl>
  );
}

export function LuckPanel({ luck }: { luck: Luck }) {
  if (!luck) return null;
  return (
    <div className={s.panel}>
      <h3>같은 횟수 2,000명 중 <b>{fmt(luck.rank)}등</b></h3>
      <div className={s.hist} aria-hidden="true">
        {luck.bars.map((h, i) => <i key={i} className={cx(i === luck.me && s.me)} style={{ height: `${Math.max(i === luck.me ? 12 : 2, h * 100)}%` }} />)}
      </div>
    </div>
  );
}

/** 받은 것 한 줄. v가 없으면 이름만(코인·쿠폰·복사) */
export interface Line { t: string; v?: number }
export const linesOf = (a: readonly Got[]): Line[] => [...a].sort((x, y) => y.v - x.v).map((x) => ({ t: gotName(x), v: x.v }));
export function GotPanel({ lines }: { lines: readonly Line[] }) {
  if (!lines.length) return null;
  return (
    <div className={s.panel}>
      <h3>받은 것</h3>
      <ul className={s.got}>{lines.slice(0, 8).map((x, i) => <li key={lines.length - i}><span>{x.t}</span>{x.v !== undefined && <b>{bigNum(x.v)}</b>}</li>)}</ul>
    </div>
  );
}

export function BuyBar({ unit, have, offers, bought, nudge, onBuy }: { unit: string; have: number; offers: Offer[]; bought: number[]; nudge: number; onBuy: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (nudge) ref.current?.scrollIntoView({ block: "nearest" }); }, [nudge]);
  return (
    // key: 다시 누를 때마다 흔들기를 처음부터
    <div key={nudge} ref={ref} className={cx(s.buy, nudge > 0 && s.nudge)}>
      <div className={s.have} aria-live="polite">{unit} <b>{have}</b></div>
      {offersNow(offers, bought).map((o) => (
        <button key={o.i} type="button" className={s.price} onClick={() => onBuy(o.i)}>
          {o.q}개{o.left !== null ? <i>{o.tag} {o.left}번</i> : o.q > 1 && <i>1개 {fmt(o.fc / o.q)}</i>}
          <b>{fmt(o.fc)} FC</b>
        </button>
      ))}
    </div>
  );
}

/** 교환소 */
export function Ways({ title, have, unit, items, onPick }: {
  title: string; have: number; unit: string;
  items: { n: number; name: string; mean: number | null; left: number | null }[]; onPick: (i: number) => void;
}) {
  return (
    <div className={s.ways}>
      <h3>{title} <b>{unit} {fmt(have)}개</b></h3>
      <div className={s.way}>
        {items.map((x, i) => (
          <button key={x.n} type="button" disabled={have < x.n || x.left === 0} onClick={() => onPick(i)}>
            <b>{x.n}<small>{unit}</small></b>
            <strong>{x.name}</strong>
            <span>{x.mean === null ? "값 없음" : <>평균 <i>{bigNum(x.mean)}</i></>}{x.left !== null && ` · ${x.left}번 남음`}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const cardColor = (x: Got) => (x.spid === null || x.lv >= 11 ? "#FFC83D" : x.lv === 10 ? "#C58BFF" : x.lv >= 8 ? "#7FD8FF" : "#93A3B8");
export function Cards({ got, small }: { got: readonly Got[]; small?: boolean }) {
  return (
    <div className={s.pcs}>
      {got.map((x, i) => {
        const style = { ...tint(cardColor(x)), animationDelay: `${Math.min(i, 12) * 90}ms` };
        if (x.spid === null && !small) return <Item key={i} img="bp" name={`BP 카드 ${bigNum(x.v)}`} />;
        if (x.spid === null) return <div key={i} className={cx(s.pc, s.bp, s.sm)} style={style}><em>BP 카드</em><b>{bigNum(x.v)}</b></div>;
        return (
          <div key={i} className={cx(s.pc, small && s.sm)} style={style}>
            <span className={s.lv}>{x.lv}강</span>
            <span className={s.se}>{x.season}</span>
            <SeasonPhoto spid={x.spid} />
            <strong>{x.name}</strong>
            <b>{bigNum(x.v)}</b>
            {!small && <em>{x.of}명 중 {x.rank}위</em>}
          </div>
        );
      })}
    </div>
  );
}
export const Compare = ({ v, mean, name = "이 상자 평균" }: { v: number; mean: number; name?: string }) => (
  <div className={s.cmp}><span>{name} <b>{bigNum(mean)}</b></span><b className={cx(v >= mean && s.good)}>{bigNum(v)}</b></div>
);
/** 그림과 이름 한 칸 */
export const Item = ({ img, cap, name }: { img: ItemKind; cap?: string; name: string }) => <div className={s.item}>{cap && <strong>{cap}</strong>}<ItemImg kind={img} /><span>{name}</span></div>;
export const Tiles = ({ children }: { children: ReactNode }) => <div className={s.tiles}>{children}</div>;

export const useDialog = (stage: Stage) => useSyncExternalStore(stage.dialog.subscribe, stage.dialog.get);
/** 실제 상점의 팝업 구성: 머리글 → 안내 → 카드 → 회색 안내 → 꽉 찬 버튼 */
export function Sheet({ stage, shop }: { stage: Stage; shop: string }) {
  const d = useDialog(stage);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!d) return;
    ref.current!.firstElementChild!.scrollIntoView({ block: "nearest" });
    const all = [...ref.current!.querySelectorAll<HTMLElement>("button:not(:disabled, [data-close])")];
    (all.find((b) => b.dataset.pri) ?? all[0])?.focus({ preventScroll: true });
    return () => stage.restore();
  }, [d, stage]);
  return (
    <div ref={ref} data-over className={cx(s.sheet, d && s.on)}>
      {d && (
        <div role="dialog" aria-modal="true" aria-labelledby="sp-msg" data-sheet className={d.side ? s.wide : undefined}>
          <h3>{shop}{d.btns?.some((b) => b.v === "x") && <button type="button" data-close aria-label="닫기" onClick={() => d.done("x")}>✕</button>}</h3>
          <div className={s.cols}>
            <div>
              <p id="sp-msg" className={s.msg}>{d.title || "이용해 주셔서 감사합니다."}{d.sub && <small>{d.sub}</small>}</p>
              {d.body && <div className={s.body}>{d.body}</div>}
              {d.opts && (
                <div className={s.picks}>
                  {d.opts.map((o) => (
                    <button key={o.v} type="button" disabled={o.off} onClick={() => d.done(o.v)}>
                      {o.cap && <strong>{o.cap}</strong>}
                      <ItemImg kind={o.img} />
                      <span>{o.name}{o.sub && <small>{o.sub}</small>}</span>
                      {o.val && <b>{o.small && <small>{o.small}</small>} {o.val}</b>}
                      <i aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
              <p className={s.note}>{d.opts ? "고르면 바로 받고, 취소할 수 없어요." : "연습이라 게임에는 지급되지 않아요."}</p>
            </div>
            {d.side}
          </div>
          {d.btns && <div className={s.bar}>{d.btns.map((b) => <button key={b.v} type="button" data-pri={b.pri || undefined} onClick={() => d.done(b.v)}>{b.label}</button>)}</div>}
        </div>
      )}
    </div>
  );
}

/** 결과 창. 평균의 몇 배인지에 따라 폭죽 크기가 달라진다. */
export function showResult(stage: Stage, r: { got: Got[]; v: number; mean: number }, title: ReactNode = "", more?: { v: string; label: string }, cap?: string) {
  const p = stage.ask({
    title,
    body: <>{cap && <strong className={s.cap}>{cap}</strong>}<Cards got={r.got} /><Compare v={r.v} mean={r.mean} /></>,
    btns: more ? [{ v: "x", label: "닫기" }, { ...more, pri: true }] : [{ v: "x", label: "확인", pri: true }],
  });
  celebrate(stage, r.v, r.mean);
  return p;
}
/** 창이 그려진 다음에 터뜨린다. */
export const celebrate = (stage: Stage, v: number, mean: number) => {
  const q = v / (mean || 1);
  requestAnimationFrame(() => stage.burst("[data-sheet]", q >= 2 ? "#FFC83D" : "#7FD8FF", q >= 3 ? 220 : q >= 1.3 ? 110 : 30, q >= 2 ? 1.1 : 0.7, 0, -60));
};
