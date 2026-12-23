import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { bigNum } from "@/lib/format";
import {
  CHEERS, copyTable, draw, hintOf, keyMean, luckOf, meanOf, multOf, NO_BOOST, openKey, pickItem, rollTable, rowsOf, shortName, simKeys, sumOf,
  type Boost, type BoxTheme,
} from "@/lib/fun/special";
import { KeyIcon, SafeBody, SafeDoor, VaultScene } from "./Art";
import { BuyBar, cx, fmt, GotPanel, linesOf, LuckPanel, Sheet, showResult, Stats, Tiles, tint, useDialog, Ways, type Line } from "./parts";
import { createStore, Stage } from "./stage";
import s from "./special.module.css";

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
  turn: number;
  door: boolean;
  loot: (Opened & { stamp: boolean }) | null;
}

export function Box({ theme, quick, onQuick }: { theme: BoxTheme; quick: boolean; onQuick: (v: boolean) => void }) {
  const [stage] = useState(() => new Stage(false));
  const [store] = useState(() => createStore<State>({
    boost: NO_BOOST, log: [], fc: 0, boxes: 0, keys: 0, total: 0, bp: 0, mean: 0, bought: theme.offers.map(() => 0), cheers: {}, lines: [], nudge: 0, turn: 0, door: false, loot: null,
  }));
  const v = useSyncExternalStore(store.subscribe, store.get);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => stage.mount(root.current!), [stage]);
  const dialog = useDialog(stage);
  const patch = (p: Partial<State>) => store.set((x) => ({ ...x, ...p }));
  const idle = () => !stage.busy && !stage.dialog.get();

  const n = v.log.length;
  const mean = useMemo(() => keyMean(theme, n), [theme, n]);
  const luck = useMemo(() => (n ? luckOf(v.total, n, (r) => simKeys(theme, n, r)) : null), [theme, n, v.total]);
  const hot = v.boost.gauge >= theme.full;
  const mult = multOf(theme, v.boost.turn);
  const colorOf = (k: number) => theme.keys.find((x) => x.k === k)!.color;
  const tile = ({ k, m }: Opened, i: number) => (
    <span key={i} className={cx(s.tile, k === 800 ? s.SSS : k === 20 && s.SS)} style={tint(colorOf(k))}><span>{k * m}{m > 1 && <small>×{m}</small>}</span></span>
  );

  /** 결과는 바로 정하고, 게이지·숫자는 문이 닫힌 뒤 commit으로 보여 준다. */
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
    return { rs, commit };
  }

  async function crack(fast: boolean) {
    patch({ turn: store.get().turn + 300 });
    await stage.wait(fast ? 250 : 620);
    patch({ door: true });
    await stage.wait(fast ? 150 : 380);
  }
  async function shut(commit: () => void) {
    patch({ door: false, loot: null });
    await stage.wait(420);
    commit();
    stage.lock(false);
  }
  async function openOne() {
    if (!idle()) return;
    if (!v.boxes) return patch({ nudge: v.nudge + 1 });
    stage.lock(true);
    const { rs: [{ k, m }], commit } = openBoxes(1);
    await crack(quick);
    const rank = theme.keys.length - 1 - theme.keys.findIndex((x) => x.k === k);
    patch({ loot: { k, m, stamp: false } });
    stage.burst("[data-safe]", colorOf(k), [16, 34, 130, 320][rank], 0.7 + rank * 0.12);
    if (m > 1) {
      await stage.wait(quick ? 200 : 450);
      patch({ loot: { k, m, stamp: true } });
      stage.burst("[data-safe]", "#FF7A3D", 60, 0.9);
    }
    await stage.wait((quick ? 350 : 800) + rank * 350, true);
    await shut(commit);
  }
  async function openMany(count: number) {
    if (!idle() || !v.boxes) return;
    stage.lock(true);
    const { rs, commit } = openBoxes(count);
    await crack(quick);
    stage.burst("[data-safe]", "#FFC83D", 120);
    await stage.wait(500);
    await shut(commit);
    await stage.ask({
      title: `${rs.length}개 열었어요`,
      body: <><Tiles>{rs.map(tile)}</Tiles><div className={s.cmp}><span /><b>열쇠 {fmt(rs.reduce((a, r) => a + r.k * r.m, 0))}개</b></div></>,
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
            { v: "keep", name: "BP 카드 받기", sub: hintOf(three), small: "평균", val: bigNum(meanOf(three)) },
            { v: "cheer", name: "고정 BP 카드", sub: `${left}번 남음`, val: bigNum(meanOf(cheer)), off: !left },
            { v: "up", name: "선수팩으로 올리기", sub: `열쇠 ${up}개 더 · 지금 ${fmt(keys)}개`, small: "평균", val: bigNum(meanOf(two)), off: keys < up },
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
          ...two.map((t, j) => ({ v: String(j), name: shortName(t), sub: `보상 ${j + 1}`, small: "평균", val: bigNum(meanOf(t)) })),
          { v: "copy", name: "열쇠 복사기", sub: `${stake}개 걸면 1.1~4배로 돌려받아요`, val: used ? "씀" : "1번", off: used || store.get().keys < stake },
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
      <div ref={root} className={s.stage} onKeyDown={stage.onKey}>
        <VaultScene />
        <canvas className={s.back} />
        <div inert={dialog !== null}>
          <BuyBar unit={theme.unit} have={v.boxes} offers={theme.offers} bought={v.bought} nudge={v.nudge} onBuy={(i) => !stage.busy && buy(i)} />
          <div className={s.grid2}>
            <div className="relative">
              <div className={cx(s.toolbar, s.vt)}>
                <label className={s.fast}><input type="checkbox" checked={quick} onChange={(e) => onQuick(e.target.checked)} />연출 빨리</label>
              </div>
              <div data-safe className={cx(s.vault, hot && s.hot, v.door && s.open, v.door && s.rattle)}>
                <SafeBody on={v.boost.gauge} />
                <div className={s.door}><SafeDoor turn={v.turn} /></div>
                <div className={cx(s.loot, v.loot && s.on)} style={v.loot ? tint(colorOf(v.loot.k)) : undefined} aria-live="polite">
                  {v.loot && (v.loot.stamp
                    ? <><span className={s.stamp}>×{v.loot.m}</span><strong>{v.loot.k * v.loot.m}<small>개</small></strong></>
                    : <><KeyIcon /><strong>{v.loot.k}<small>개</small></strong></>)}
                </div>
              </div>
              <p className={s.mult}>{hot ? <>이번 {theme.unit}는 <b>×{mult}</b></> : <><b>×{mult}</b>까지 {theme.full - v.boost.gauge}개</>}</p>
              <div className={s.acts}>
                <button type="button" data-main className={cx(s.act, s.pri)} onClick={openOne}>{theme.unit} {v.boxes ? "열기" : "사기"}</button>
                <button type="button" className={s.act} disabled={v.boxes < 2} onClick={() => openMany(10)}>{Math.min(10, v.boxes) || 10}개</button>
                <button type="button" className={s.act} disabled={!v.boxes || hot} onClick={() => openMany(theme.full - v.boost.gauge)}>부스트 전까지</button>
              </div>
            </div>
            <div>
              <div className={s.panel}>
                <h3>한 번에 나오는 열쇠</h3>
                <ul className={s.odds}>
                  {theme.keys.map((x) => (
                    <li key={x.k} style={tint(x.color)}><KeyIcon /><b>{x.k}</b><span>{x.percent}%</span><span>{v.log.filter((o) => o.k === x.k).length}<em>번</em></span></li>
                  ))}
                </ul>
              </div>
              <div className={s.panel}><h3>연 {theme.unit} <b>{n}개</b></h3><div className={s.log}>{v.log.slice(0, 12).map(tile)}</div></div>
              <LuckPanel luck={luck} />
              <GotPanel lines={v.lines} />
            </div>
          </div>
          <Ways wide title="열쇠 교환소" have={v.keys} unit="열쇠" onPick={exchange} items={theme.exchange.map((x) => ({ n: x.k, name: x.name, mean: meanOf(x.sn), left: null }))} />
        </div>
        <Sheet stage={stage} />
        <canvas className={s.front} />
      </div>
    </>
  );
}
