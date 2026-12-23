import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { bigNum } from "@/lib/format";
import {
  CHEERS, copyTable, draw, hintOf, keyMean, luckOf, meanOf, multOf, NO_BOOST, openKey, pickItem, rollTable, rowsOf, shortName, simKeys, sumOf,
  type Boost, type BoxTheme,
} from "@/lib/fun/special";
import { Bolt, DerbyScene, KeyBox, KeyIcon } from "./Art";
import { BuyBar, cx, fmt, GotPanel, Item, linesOf, LuckPanel, Sheet, showResult, Stats, Tiles, tint, useDialog, type Line } from "./parts";
import { createStore, Stage } from "./stage";
import s from "./special.module.css";

/** 교환소 묶음: [이름, 처음, 끝] */
const GROUPS = [["더블 드로우", 0, 2], ["세컨드 찬스", 2, 5], ["아이템 교환", 5, 6]] as const;

type Opened = { k: number; m: number };
interface State {
  boost: Boost;
  log: Opened[];
  fc: number;
  boxes: number;
  /** 지금 가진 열쇠와 상자에서 받은 열쇠 합 */
  keys: number;
  total: number;
  bp: number;
  mean: number;
  bought: number[];
  cheers: Record<number, number>;
  lines: Line[];
  nudge: number;
  /** 하나씩 이어서 여는 중 */
  auto: boolean;
  /** 개봉 영상: 가장 높은 등급, 받은 합, 배수. burst면 받은 개수를 보여 준다. */
  cine: { id: number; k: number; sum: number; m: number; burst: boolean } | null;
}

export function Box({ theme, quick, onQuick }: { theme: BoxTheme; quick: boolean; onQuick: (v: boolean) => void }) {
  const [stage] = useState(() => new Stage());
  const [store] = useState(() => createStore<State>({
    boost: NO_BOOST, log: [], fc: 0, boxes: 0, keys: 0, total: 0, bp: 0, mean: 0, bought: theme.offers.map(() => 0), cheers: {}, lines: [], nudge: 0, auto: false, cine: null,
  }));
  const v = useSyncExternalStore(store.subscribe, store.get);
  const root = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  useEffect(() => stage.mount(root.current!), [stage]);
  const dialog = useDialog(stage);
  const patch = (p: Partial<State>) => store.set((x) => ({ ...x, ...p }));
  const idle = () => !stage.busy && !stage.dialog.get();

  const n = v.log.length;
  const mean = useMemo(() => keyMean(theme, n), [theme, n]);
  const luck = useMemo(() => (n ? luckOf(v.total, n, (r) => simKeys(theme, n, r)) : null), [theme, n, v.total]);
  const hot = v.boost.gauge >= theme.full;
  const mult = multOf(theme, v.boost.turn);
  const gradeOf = (k: number) => theme.keys.find((x) => x.k === k)!;
  const tile = ({ k, m }: Opened, i: number) => (
    <span key={i} className={cx(s.tile, s.keytile)} style={tint(gradeOf(k).color)}><span>{k * m}{m > 1 && <small>×{m}</small>}</span></span>
  );

  /** 결과는 바로 정하고, 게이지·숫자는 영상이 끝난 뒤 commit으로 보여 준다. */
  function openBoxes(count: number) {
    const x = store.get();
    let boost = x.boost;
    const rs = Array.from({ length: Math.min(count, x.boxes) }, () => {
      const { k, m, next } = openKey(theme, boost, Math.random);
      boost = next;
      return { k, m };
    });
    const sum = rs.reduce((a, r) => a + r.k * r.m, 0);
    const commit = () => store.set((y) => ({ ...y, boost, log: [...rs].reverse().concat(y.log), boxes: y.boxes - rs.length, keys: y.keys + sum, total: y.total + sum }));
    return { rs, sum, commit };
  }

  /** 뚜껑이 열리며 등급 글자가 뜨고(2.5초), 등급 색 화면에 받은 개수가 나온다. */
  async function film(rs: Opened[], sum: number) {
    const k = Math.max(...rs.map((r) => r.k));
    const rank = theme.keys.length - 1 - theme.keys.indexOf(gradeOf(k));
    const cine = { id: (store.get().cine?.id ?? 0) + 1, k, sum, m: rs.length === 1 ? rs[0].m : 1, burst: false };
    patch({ cine });
    requestAnimationFrame(() => skipRef.current?.focus({ preventScroll: true }));
    if (!quick) {
      await stage.wait(850);
      stage.burst("[data-cine]", gradeOf(k).color, [30, 60, 140, 260][rank], 0.9 + rank * 0.12);
      await stage.wait(1650);
    }
    patch({ cine: { ...cine, burst: true } });
    if (rank > 1) stage.burst("[data-cine]", "#FFE0B0", rank * 90, 1);
    await stage.wait((quick ? 500 : 1000) + rank * 300, true);
  }
  async function open(count: number, auto = false) {
    if (!idle()) return;
    if (!v.boxes) return patch({ nudge: v.nudge + 1 });
    stage.lock(true);
    stage.remember();
    patch({ auto });
    let rs: Opened[], sum: number;
    do {
      const opened = openBoxes(count);
      rs = opened.rs;
      sum = opened.sum;
      await film(rs, sum);
      opened.commit();
    } while (store.get().auto && store.get().boxes);
    patch({ auto: false, cine: null });
    stage.lock(false);
    if (auto) return stage.restore();
    await stage.ask({
      title: <>열쇠 <em>{fmt(sum)}개</em>를 받았어요.</>,
      body: rs.length > 1 ? <div className={s.scroll}><Tiles>{rs.map(tile)}</Tiles></div> : <Item img="key" name={`DERBY 프리미엄 열쇠 ${fmt(sum)}개`} />,
      btns: [{ v: "x", label: "확인", pri: true }],
    });
  }

  async function exchange(i: number) {
    const b = theme.exchange[i];
    if (!idle() || store.get().keys < b.k) return;
    const pay = (k: number) => patch({ keys: store.get().keys - k });
    pay(b.k);
    let sn = b.sn;
    if (b.copy) sn = await pickOfTwo(b.name, b.sn, b.copy);
    else if (b.second) {
      const [, two, three] = rowsOf(b.sn).map((r) => r[0] as number);
      sn = pickItem(b.sn, Math.random);
      if (sn === three) {
        const { cheer, up } = b.second;
        const { cheers, keys } = store.get();
        const left = CHEERS - (cheers[i] ?? 0);
        const c = await stage.ask({
          title: "BP 카드가 나왔어요", sub: "바꿀 수 있어요",
          opts: [
            { v: "keep", img: "bp", name: "BP 카드 받기", sub: hintOf(three), small: "평균", val: bigNum(meanOf(three)) },
            { v: "cheer", img: "bp", name: "고정 BP 카드", sub: `${left}번 남음`, val: bigNum(meanOf(cheer)), off: !left },
            { v: "up", img: "pack", name: "선수팩으로 올리기", sub: `열쇠 ${up}개 더 · 지금 ${fmt(keys)}개`, small: "평균", val: bigNum(meanOf(two)), off: keys < up },
          ],
        });
        if (c === "cheer") { sn = cheer; patch({ cheers: { ...cheers, [i]: (cheers[i] ?? 0) + 1 } }); }
        if (c === "up") { sn = two; pay(up); }
      }
    }
    const got = draw(sn, Math.random);
    const x = store.get();
    patch({ bp: x.bp + sumOf(got), mean: x.mean + meanOf(sn), lines: [...linesOf(got), ...x.lines] });
    await showResult(stage, { got, v: sumOf(got), mean: meanOf(sn) }, sn === b.sn ? b.name : shortName(sn));
  }
  /** 더블 드로우: 둘 중 하나를 고른다. 그 전에 열쇠 복사기를 한 번 쓸 수 있다. */
  async function pickOfTwo(name: string, sn: number, stake: number): Promise<number> {
    const two = [pickItem(sn, Math.random), pickItem(sn, Math.random)];
    for (let used = false; ; used = true) {
      const c = await stage.ask({
        title: name, sub: "둘 중 하나를 골라요",
        opts: [
          ...two.map((t, j) => ({ v: String(j), img: shortName(t).includes("BP 카드") ? "bp" as const : "pack" as const, cap: `보상 ${j + 1}`, name: shortName(t), small: "평균", val: bigNum(meanOf(t)) })),
          { v: "copy", img: "key", name: "열쇠 복사기", sub: `${stake}개 걸면 1.1~4배로 돌려받아요`, val: used ? "씀" : "1번", off: used || store.get().keys < stake },
        ],
      });
      if (c !== "copy") return two[+c];
      const m = rollTable(copyTable(theme.copySn), Math.random);
      const back = Math.round(stake * m);
      const x = store.get();
      patch({ keys: x.keys + back - stake, lines: [{ t: `열쇠 복사 ×${m} (+${back - stake}개)` }, ...x.lines] });
      await stage.ask({ title: "열쇠 복사", body: <><div className={s.multi}>×{m}</div><div className={s.cmp}><span>{stake}개 →</span><b>{back}개</b></div></>, btns: [{ v: "x", label: "보상 고르기", pri: true }] });
    }
  }

  const buy = (i: number) => patch({ fc: v.fc + theme.offers[i].fc, boxes: v.boxes + theme.offers[i].q, bought: v.bought.map((x, j) => (j === i ? x + 1 : x)) });

  return (
    <>
      <Stats
        fc={v.fc} luck={luck}
        items={[
          { name: "받은 열쇠", value: `${fmt(v.total)}개`, small: n ? `평균 ${fmt(mean)}개` : "" },
          { name: "교환해서 받은 BP", value: bigNum(v.bp), small: v.mean ? `평균 ${bigNum(v.mean)}` : "" },
        ]}
      />
      <div ref={root} className={cx(s.stage, s.derby)} onKeyDown={stage.onKey}>
        <DerbyScene />
        <canvas className={s.back} />
        <div inert={dialog !== null}>
          <BuyBar unit={theme.unit} have={v.boxes} offers={theme.offers} bought={v.bought} nudge={v.nudge} onBuy={(i) => !stage.busy && buy(i)} />
          <div className={s.playhead}>
            <h3>상자 열기</h3>
            <label className={s.fast}><input type="checkbox" checked={quick} onChange={(e) => onQuick(e.target.checked)} />연출 빨리</label>
            <div className={cx(s.boost, hot && s.hot)} role="img" aria-label={hot ? `스페셜 부스트 ${mult}배` : `스페셜 부스트 ${v.boost.gauge}/${theme.full}`}>
              <span>스페셜 부스트</span>
              {Array.from({ length: theme.full }, (_, i) => <i key={i} className={cx(i < v.boost.gauge && s.on)}>{i === theme.full - 1 && `X${mult}`}</i>)}
            </div>
          </div>
          <div className={s.play}>
            <ul className={s.grades}>
              {theme.keys.map((x) => (
                <li key={x.k} style={tint(x.color)}>
                  <span><KeyIcon /></span>
                  <div>{x.grade[0]}<b>X{x.k * (hot ? mult : 1)}</b></div>
                  <small>{x.percent}%<br />{v.log.filter((o) => o.k === x.k).length}번</small>
                </li>
              ))}
            </ul>
            <div className={s.showbox}><KeyBox /><strong>DERBY 프리미엄 열쇠 상자</strong>{hot && <em>X{mult}</em>}</div>
            <div className={s.opens}>
              <h4>한번에 1개씩 열기</h4>
              <div>
                <button type="button" className={s.hotbtn} onClick={() => open(1, true)}>자동 열기</button>
                <button type="button" data-main onClick={() => open(1)}>직접 열기</button>
              </div>
              <h4>한번에 여러개 열기</h4>
              <button type="button" className={s.hotbtn} onClick={() => open(150)}>보유 상자 모두 열기 <small>(최대 150개)</small></button>
              <button type="button" onClick={() => open(10)}>10개 열기</button>
              <button type="button" disabled={hot} onClick={() => open(theme.full - v.boost.gauge)}>스페셜 부스트 전까지 열기</button>
            </div>
          </div>
          {n > 0 && (
            <div className={s.trio}>
              <div className={s.panel}><h3>연 상자 <b>{fmt(n)}개</b></h3><div className={s.log}>{v.log.slice(0, 12).map(tile)}</div></div>
              <LuckPanel luck={luck} />
              <GotPanel lines={v.lines} />
            </div>
          )}
          <div className={cx(s.ways, s.trade)}>
            <h3>열쇠 교환소 <b><KeyIcon />{fmt(v.keys)}개</b></h3>
            <div>
              {GROUPS.map(([title, from, to]) => (
                <section key={title} style={{ flexGrow: to - from }}>
                  <h4>{title}</h4>
                  <div>
                    {theme.exchange.slice(from, to).map((x, i) => (
                      <button key={x.k} type="button" disabled={v.keys < x.k} onClick={() => exchange(from + i)}>
                        <b><KeyIcon />{x.k}</b>
                        <span className={s.mini}><KeyBox /></span>
                        <strong>{x.name}</strong>
                        <small>평균 {bigNum(meanOf(x.sn))}</small>
                        <i>교환하기</i>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </div>
        <div data-over aria-hidden={!v.cine} inert={!v.cine} onClick={stage.skip} className={cx(s.cine, v.cine && s.on)} style={v.cine ? tint(gradeOf(v.cine.k).color) : undefined}>
          {v.cine && (
            <div className={s.reel}>
              <span key={v.cine.id} className={cx(s.film, s.dark, v.cine.burst && s.sum)} data-cine>
                {v.cine.burst ? (
                  <><KeyBox key="sum" className={s.full} keys={v.cine.sum} /><b>{fmt(v.cine.sum)}{v.cine.m > 1 && <small>X{v.cine.m}</small>}</b><em aria-live="polite">{gradeOf(v.cine.k).grade[0]}<span className="sr-only"> 열쇠 {v.cine.sum}개</span></em></>
                ) : <><KeyBox className={s.opening} /><span className={s.spark} /><Bolt /><strong>{gradeOf(v.cine.k).grade[1]}</strong></>}
              </span>
              <button type="button" ref={skipRef} onClick={() => patch({ auto: false })} onKeyDown={(e) => { if (v.auto && e.key !== "Escape") e.stopPropagation(); }}>{v.auto ? "그만 열기" : v.cine.burst ? "확인" : "건너뛰기"}</button>
            </div>
          )}
        </div>
        <Sheet stage={stage} shop={theme.name} />
        <canvas className={s.front} />
      </div>
    </>
  );
}
