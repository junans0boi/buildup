import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { bigNum } from "@/lib/format";
import {
  bagMean, CELLS, coinValue, copyTable, draw, GRADE_COLOR, GRADE_ORDER, gradeOf, hintOf, ledgerMean, luckOf, makeBag, meanOf, rollTable, simLedger, sumOf, tableMean,
  type BoardTheme, type Cell, type Entry, type Game, type Got, type GradeName, type Pick,
} from "@/lib/fun/special";
import { BoxBody, BoxLid, Flake, ItemImg, Ribbons, WinterScene, type ItemKind } from "./Art";
import { BuyBar, Cards, celebrate, Compare, cx, GotPanel, Item, linesOf, LuckPanel, Sheet, showResult, Stats, Tiles, tint, useDialog, Ways, type Line } from "./parts";
import { createStore, Stage, type Choice } from "./stage";
import s from "./special.module.css";

const GOLD = "#FFC83D";
/** 개봉 창에 내리는 눈과 SSS 글자 둘레의 금색 눈송이 */
const FLAKES = Array.from({ length: 12 }, (_, i) => ({ left: `${(i * 37 + 4) % 97}%`, top: `${(i * 53) % 90}%`, width: 8 + ((i * 5) % 3) * 5, animationDelay: `${-i * 0.7}s` }));
const CORNERS = [[-4, 58, 27], [78, 62, 24], [84, 3, 14], [6, 6, 10], [27, 84, 9], [66, 4, 8]].map(([x, y, w]) => ({ left: `${x}%`, top: `${y}%`, width: `${w}%`, color: "#F0B85A", animation: "none" }));
type Mode = "ask" | "item" | "coin";
const MODES: [Mode, string][] = [["ask", "직접 고르기"], ["item", "전부 아이템"], ["coin", "전부 코인"]];

/** bag이 null이면 아직 판을 안 만든 상태: 보상을 다 골라야 만든다. */
interface Table { id: number; picks: Pick[]; bag: Cell[] | null; open: ({ label: string } | null)[]; last: number }
const randomOf = <T,>(a: T[]): T | undefined => a[Math.floor(Math.random() * a.length)];
let tableId = 0;
const newTable = (picks: Pick[]): Table => ({ id: tableId++, picks, bag: null, open: Array(CELLS).fill(null), last: -1 });
interface State {
  game: number;
  mode: Mode;
  fc: number;
  bp: number;
  coin: number;
  /** games[0]을 한 횟수(every번마다 0으로)와 받을 보너스 수 */
  streak: number;
  bonus: number;
  tickets: number[];
  bought: number[][];
  used: Record<number, number>;
  tables: Table[];
  led: Entry[];
  lines: Line[];
  nudge: number;
  wig: number | null;
  cine: { k: GradeName; burst: boolean } | null;
}

export function Board({ theme, quick, onQuick }: { theme: BoardTheme; quick: boolean; onQuick: (v: boolean) => void }) {
  const [stage] = useState(() => new Stage());
  const [store] = useState(() => createStore<State>({
    game: 0, mode: "ask", fc: 0, bp: 0, coin: 0, streak: 0, bonus: 0, tickets: theme.games.map(() => 0), bought: theme.games.map((g) => g.offers.map(() => 0)),
    used: {}, tables: theme.games.map((g) => newTable(g.slots.map(() => null))), led: [], lines: [], nudge: 0, wig: null, cine: null,
  }));
  const g = useSyncExternalStore(store.subscribe, store.get);
  const dialog = useDialog(stage);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => stage.mount(root.current!), [stage]);
  const cineRef = useRef<HTMLDivElement>(null);
  const COIN = coinValue(theme);

  const game = theme.games[g.game];
  const special = g.game === 0;
  const table = g.tables[g.game];
  const have = g.tickets[g.game];
  const bag = useMemo(() => table.bag ?? makeBag(game, table.picks, () => 0.5), [table.bag, table.picks, game]);
  const rest = bag.filter((_, i) => !table.open[i]);
  const now = bagMean(rest);
  const fresh = bagMean(bag);
  const better = rest.length < CELLS && now < fresh * 0.999;
  const got = g.bp + g.coin * COIN;
  const mean = useMemo(() => ledgerMean(theme, g.led), [theme, g.led]);
  const luck = useMemo(() => (g.led.length ? luckOf(got, g.led.length, (r) => simLedger(theme, g.led, r)) : null), [theme, g.led, got]);

  const patch = (p: Partial<State>) => store.set((x) => ({ ...x, ...p }));
  const setTable = (p: Partial<Table>) => store.set((x) => ({ ...x, tables: x.tables.map((t, i) => (i === x.game ? { ...t, ...p } : t)) }));
  const idle = () => !stage.busy && !stage.dialog.get();
  const cur = () => { const x = store.get(); return { x, game: theme.games[x.game], table: x.tables[x.game], have: x.tickets[x.game] }; };
  const freeCell = () => {
    const free = cur().table.open.flatMap((o, i) => (o ? [] : [i]));
    return randomOf(free);
  };
  const setLabel = (i: number, label: string) => setTable({ open: cur().table.open.map((o, j) => (j === i ? { label } : o)) });

  /** 참여권 1개로 칸을 연다. 등급만 보이고 보상은 고른 뒤에 받는다. */
  function take(i: number): Cell {
    const { x, table: t } = cur();
    const hit = x.game === 0 && x.streak + 1 === theme.every;
    patch({
      tickets: x.tickets.map((n, j) => (j === x.game ? n - 1 : n)),
      ...(x.game === 0 && { streak: hit ? 0 : x.streak + 1, bonus: x.bonus + (hit ? 1 : 0) }),
    });
    setTable({ open: t.open.map((o, j) => (j === i ? { label: "" } : o)), last: i });
    return t.bag![i];
  }
  /** 보상을 받고 운 계산에 쓸 기록을 남긴다. */
  function award(g: Game, c: Cell, coin: boolean, entry: Entry): { got: Got[]; coin: number; v: number; mean: number } {
    const x = store.get();
    if (coin) {
      const n = gradeOf(g, c.k).coin;
      patch({ coin: x.coin + n, led: [...x.led, entry], lines: [{ t: `${c.k} → 코인 ${n}개` }, ...x.lines] });
      return { got: [], coin: n, v: n * COIN, mean: n * COIN };
    }
    const a = draw(c.sn, Math.random);
    patch({ bp: x.bp + sumOf(a), led: [...x.led, entry], lines: [...linesOf(a), ...x.lines] });
    return { got: a, coin: 0, v: sumOf(a), mean: meanOf(c.sn) };
  }
  const awardCell = (i: number, c: Cell, coin: boolean) => {
    const { game: gm, table: t } = cur();
    const w = award(gm, c, coin, { board: t.id, game: gm, picks: t.picks, coin });
    setLabel(i, coin ? `코인 ${w.coin}` : bigNum(w.v));
    return w;
  };
  const itemChoice = (gm: Game, k: GradeName, sn: number, v: string): Choice =>
    sn === gradeOf(gm, k).bp
    ? { v, img: "bp", cap: "아이템으로 받기", name: "행운의 BP 카드", sub: hintOf(sn), small: "평균", val: bigNum(meanOf(sn)) }
    : { v, img: "box", cap: "아이템으로 받기", name: "선수팩 상자", sub: hintOf(sn), small: "평균", val: bigNum(meanOf(sn)) };
  const coinChoice = (gm: Game, k: GradeName): Choice => ({ v: "coin", img: "coin", cap: "코인으로 받기", name: `프리미엄 코인 ${gradeOf(gm, k).coin}개`, small: "평균", val: bigNum(gradeOf(gm, k).coin * COIN) });
  const askHow = (k: GradeName, opts: Choice[]) => stage.ask({
    title: opts.length > 2 ? <>획득하실 보상을 선택해 주세요.<br />아래 보상 중 1개만 획득할 수 있습니다.</> : <><em>{theme.games[0].name} 게임</em><br /><em>{k}</em> 등급 당첨 보상을 선택해주세요.</>,
    opts, side: <CoinList theme={theme} have={store.get().coin} used={store.get().used} />,
  });
  const coinBox = (n: number, cap: string, more?: string) => stage.ask({
    title: "", body: <Item img="coin" cap={cap} name={`프리미엄 코인 ${n}개`} />,
    btns: more ? [{ v: "x", label: "닫기" }, { v: "more", label: more, pri: true }] : [{ v: "x", label: "확인", pri: true }],
  });
  /** 49칸을 다 열면 참여권 1개를 받고 새 판을 만든다. */
  function refill() {
    const { x, table: t } = cur();
    if (!t.open.every(Boolean)) return;
    patch({ tickets: x.tickets.map((n, j) => (j === x.game ? n + 1 : n)) });
    setTable(newTable(t.picks));
  }

  /** 가운데 개봉 연출. 순서와 시간은 실제 상점과 같다: 가만히 0.8초 → 뚜껑 → 빛 속으로 → 글자. SSS만 한 번 뒤로 빠진다. 누르면 바로 글자. */
  async function cine(k: GradeName) {
    const rank = GRADE_ORDER.indexOf(k);
    stage.remember();
    patch({ cine: { k, burst: false } });
    requestAnimationFrame(() => cineRef.current?.focus({ preventScroll: true }));
    await stage.wait(k === "SSS" ? 2200 : 1650);
    patch({ cine: { k, burst: true } });
    stage.burst("[data-cine]", k === "SSS" ? GOLD : GRADE_COLOR[k], [26, 45, 80, 140, 240][rank], 0.7 + rank * 0.12);
    await stage.wait(k === "SSS" ? 1300 : 950);
    patch({ cine: null });
  }
  /** 제자리에서 흔들고 여는 짧은 연출 */
  async function wiggle(i: number, ms: number): Promise<Cell> {
    patch({ wig: i });
    await stage.wait(ms);
    const c = take(i);
    patch({ wig: null });
    const rank = GRADE_ORDER.indexOf(c.k);
    stage.burst(`[data-cell="${i}"]`, GRADE_COLOR[c.k], [8, 16, 40, 90, 200][rank], 0.5 + rank * 0.1);
    return c;
  }

  async function openOne(i: number | undefined): Promise<void> {
    const start = cur();
    if (!idle() || i === undefined || !start.table.bag || start.table.open[i]) return;
    if (!start.have) return patch({ nudge: start.x.nudge + 1 });
    stage.lock(true);
    let c: Cell;
    if (quick || stage.still) c = await wiggle(i, 260);
    else {
      c = start.table.bag[i];
      await cine(c.k);
      take(i);
    }
    stage.lock(false);
    const canCoin = gradeOf(start.game, c.k).coin > 0;
    const coin = canCoin && (start.x.mode === "coin" || (start.x.mode === "ask" && (await askHow(c.k, [itemChoice(start.game, c.k, c.sn, "item"), coinChoice(start.game, c.k)])) === "coin"));
    const w = awardCell(i, c, coin);
    const more = cur().have > 0 && cur().table.open.some((o) => !o);
    const cap = `${c.k} 등급`;
    const v = coin ? await coinBox(w.coin, cap, more ? "하나 더" : undefined) : await showResult(stage, w, "", more ? { v: "more", label: "하나 더" } : undefined, cap);
    refill();
    if (v === "more" && more) return openOne(freeCell());
  }

  async function openTen() {
    const { x, have: n, table: t, game: gm } = cur();
    if (!idle() || !t.bag || n < 2) return;
    stage.lock(true);
    const rs: { i: number; c: Cell }[] = [];
    for (let j = Math.min(10, n); j > 0; j--) {
      const i = freeCell();
      if (i === undefined) break;
      rs.push({ i, c: await wiggle(i, 110) });
    }
    await stage.wait(450);
    stage.lock(false);
    rs.sort((a, b) => GRADE_ORDER.indexOf(b.c.k) - GRADE_ORDER.indexOf(a.c.k));
    const coins = rs.reduce((s, r) => s + gradeOf(gm, r.c.k).coin, 0);
    const coin = coins > 0 && (x.mode === "coin" || (x.mode === "ask" && (await stage.ask({
      title: `${rs.length}개 열었어요`,
      body: <div className="mb-3"><Tiles>{rs.map(({ i, c }) => <span key={i} className={cx(s.tile, s[c.k])} style={tint(GRADE_COLOR[c.k])}>{c.k}</span>)}</Tiles></div>,
      opts: [{ v: "item", img: "box", cap: "아이템으로 받기", name: "전부 아이템" }, { v: "coin", img: "coin", cap: "코인으로 받기", name: `프리미엄 코인 ${coins}개` }],
    })) === "coin"));
    const ws = rs.map((r) => awardCell(r.i, r.c, coin));
    if (coin) await coinBox(coins, `${rs.length}개 합계`);
    else {
      const sum = (k: "v" | "mean") => ws.reduce((s, w) => s + w[k], 0);
      const p = stage.ask({
        title: `${rs.length}개 결과`,
        body: <><div className={s.scroll}><Cards small got={ws.flatMap((w) => w.got).sort((a, b) => b.v - a.v)} /></div><Compare v={sum("v")} mean={sum("mean")} name="이 상자들 평균" /></>,
        btns: [{ v: "x", label: "확인", pri: true }],
      });
      celebrate(stage, sum("v"), sum("mean"));
      await p;
    }
    refill();
  }

  /** every번 보너스: 그대로 받거나 FC·참여권을 더 내고 올린다. */
  async function takeBonus() {
    const { x } = cur();
    const gm = theme.games[0];
    if (!idle() || !x.bonus) return;
    const v = await stage.ask({
      title: `${theme.every}번 보너스`,
      opts: theme.bonus.map((b) => ({
        v: b.k, img: "box", cap: `${b.k} 등급`, name: b.fc || b.tickets ? `${b.k}로 올리기` : `${b.k} 받기`, sub: b.tickets ? `지금 ${x.tickets[0]}개 있어요` : undefined,
        val: b.fc ? `${b.fc.toLocaleString("ko-KR")} FC` : b.tickets ? `참여권 ${b.tickets}개` : "무료", off: x.tickets[0] < (b.tickets ?? 0),
      })),
      btns: [{ v: "x", label: "나중에" }],
    });
    const b = theme.bonus.find((y) => y.k === v);
    if (!b) return;
    patch({ bonus: x.bonus - 1, fc: x.fc + (b.fc ?? 0), tickets: x.tickets.map((n, j) => (j === 0 ? n - (b.tickets ?? 0) : n)) });
    const { pack, bp } = gradeOf(gm, b.k);
    const how = x.mode === "coin" ? "coin" : await askHow(b.k, [itemChoice(gm, b.k, pack!, "pack"), itemChoice(gm, b.k, bp, "bp"), coinChoice(gm, b.k)]);
    const sn = how === "bp" ? bp : pack!;
    const coinV = gradeOf(gm, b.k).coin * COIN;
    const w = award(gm, { k: b.k, sn }, how === "coin", how === "coin" ? { mean: coinV, sim: () => coinV } : { mean: meanOf(sn), sim: (r) => sumOf(draw(sn, r)) });
    await (how === "coin" ? coinBox(w.coin, `${theme.every}번 보너스`) : showResult(stage, w, "", undefined, `${theme.every}번 보너스`));
  }

  async function exchange(i: number) {
    const { n, name, sn, limit, copy } = theme.coins[i];
    const { x } = cur();
    if (!idle() || x.coin < n || (limit && (x.used[i] ?? 0) >= limit)) return;
    patch({ coin: x.coin - n, used: { ...x.used, [i]: (x.used[i] ?? 0) + 1 } });
    if (copy) {
      const t = copyTable(copy.sn);
      const v = await stage.ask({
        title: name, sub: "받기 전에 코인 복사기를 한 번 쓸 수 있어요",
        opts: [
          { v: "copy", img: "coin", name: `코인 ${copy.stake}개 걸고 복사`, sub: `${copy.stake}개는 돌려받고 ${t.at(-1)![0]}~${t[0][0]}개 더`, val: `평균 +${tableMean(t).toFixed(1)}`, off: store.get().coin < copy.stake },
          { v: "no", img: "box", name: "그냥 받기" },
        ],
      });
      if (v === "copy") {
        const k = rollTable(t, Math.random);
        const y = store.get();
        patch({ coin: y.coin + k, led: [...y.led, { mean: tableMean(t) * COIN, sim: (r) => rollTable(t, r) * COIN }], lines: [{ t: `코인 복사 +${k}개` }, ...y.lines] });
        await stage.ask({ title: "코인 복사", body: <div className={s.multi}>+{k}</div>, btns: [{ v: "x", label: "상자 받기", pri: true }] });
      }
    }
    // 낸 코인만큼 빼고 받은 것을 더해야 '받은 가치'와 맞는다.
    const y = store.get();
    const paid = n * COIN;
    if (sn === null) return patch({ led: [...y.led, { mean: -paid, sim: () => -paid }], lines: [{ t: name }, ...y.lines] });
    const a = draw(sn, Math.random);
    patch({ bp: y.bp + sumOf(a), led: [...y.led, { mean: meanOf(sn) - paid, sim: (r) => sumOf(draw(sn, r)) - paid }], lines: [...linesOf(a), ...y.lines] });
    await showResult(stage, { got: a, v: sumOf(a), mean: meanOf(sn) }, name);
  }

  const buy = (i: number) => patch({
    fc: g.fc + game.offers[i].fc, tickets: g.tickets.map((n, j) => (j === g.game ? n + game.offers[i].q : n)),
    bought: g.bought.map((b, j) => (j === g.game ? b.map((n, k) => (k === i ? n + 1 : n)) : b)),
  });
  const make = () => {
    setTable({ bag: makeBag(game, table.picks, Math.random) });
    if (!have) patch({ nudge: g.nudge + 1 });
  };

  return (
    <>
      <Stats
        fc={g.fc} luck={luck}
        items={[{ name: "받은 가치", value: bigNum(got), small: g.coin ? `코인 ${g.coin}개 포함` : "" }, { name: "평균이면", value: bigNum(mean) }]}
      />
      <div ref={root} className={cx(s.stage, s.warm)} onKeyDown={stage.onKey}>
        <WinterScene />
        <canvas className={s.back} />
        <div inert={dialog !== null}>
          <div className={s.toolbar}>
            <div className={s.seg} role="group" aria-label="판 고르기">
              {theme.games.map((x, i) => <button key={x.name} type="button" aria-pressed={i === g.game} onClick={() => idle() && patch({ game: i })}>{x.name}</button>)}
            </div>
            {special && (
              <div className={s.mode} role="group" aria-label="보상 받는 방법">
                {MODES.map(([v, name]) => <button key={v} type="button" aria-pressed={v === g.mode} onClick={() => patch({ mode: v })}>{name}</button>)}
              </div>
            )}
            <label className={s.fast}><input type="checkbox" checked={quick} onChange={(e) => onQuick(e.target.checked)} />연출 빨리</label>
          </div>
          <BuyBar unit="참여권" have={have} offers={game.offers} bought={g.bought[g.game]} nudge={g.nudge} onBuy={(i) => !stage.busy && buy(i)} />
          <div className={s.grid2}>
            <div>
              {table.bag ? (
                <>
                  <div className={s.shelf}>
                    {table.bag.map((c, i) => {
                      const o = table.open[i];
                      return o ? (
                        <div key={i} data-cell={i} className={cx(s.cell, s.open, i === table.last && s.last)} role="img" aria-label={`${i + 1}번, ${c.k} ${o.label}`}>
                          <span className={cx(s.tile, s[c.k])} style={tint(GRADE_COLOR[c.k])}>{c.k}{o.label && <small>{o.label}</small>}</span>
                        </div>
                      ) : (
                        <button key={i} type="button" data-cell={i} className={cx(s.cell, i === g.wig && s.wig)} aria-label={`${i + 1}번 상자`} onClick={() => openOne(i)}>
                          <BoxBody /><BoxLid /><b>{i + 1}</b>
                        </button>
                      );
                    })}
                  </div>
                  <div className={s.acts}>
                    <button type="button" data-main className={cx(s.act, s.pri)} onClick={() => openOne(freeCell())}>{have ? "아무거나 열기" : "참여권 사기"}</button>
                    <button type="button" className={s.act} disabled={have < 2 || rest.length < 2} onClick={openTen}>{Math.min(10, have, rest.length) || 10}개 열기</button>
                    <button type="button" className={cx(s.act, better && s.hint)} disabled={rest.length === CELLS} onClick={() => idle() && setTable(newTable(table.picks))}>판 리셋</button>
                  </div>
                </>
              ) : (
                <Setup game={game} picks={table.picks} onPick={(i, p) => setTable({ picks: table.picks.map((x, j) => (j === i ? p : x)) })} onMake={make} />
              )}
            </div>
            <div>
              <div className={s.panel}>
                <h3>남은 상자 <b>{rest.length} / {CELLS}</b></h3>
                <ul className={s.odds}>
                  {game.grades.map(({ k, cells }) => {
                    const n = rest.filter((c) => c.k === k).length;
                    return (
                      <li key={k} className={cx(!n && s.gone)} style={tint(GRADE_COLOR[k])}>
                        <b>{k}</b><span>{n}<em> / {cells}</em></span><span>{((n / (rest.length || 1)) * 100).toFixed(1)}%</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
              {special && (
                <div className={s.panel}>
                  <h3>{theme.every}번마다 {theme.bonus[0].k} 하나 더 <b>{g.streak} / {theme.every}</b></h3>
                  <div className={s.seven} aria-hidden="true">
                    {Array.from({ length: theme.every }, (_, i) => <i key={i} className={cx(i < g.streak && s.on)}>{i === theme.every - 1 ? theme.bonus[0].k : i + 1}</i>)}
                  </div>
                </div>
              )}
              {g.bonus > 0 && <div className={s.panel}><button type="button" className={cx(s.act, s.pri, "w-full")} onClick={takeBonus}>보너스 받기 {g.bonus}개</button></div>}
              <div className={s.panel}>
                <h3>남은 상자 평균 <b>{bigNum(now)}</b></h3>
                <p>새 판은 <b className={cx("num", better && "text-amber")}>{bigNum(fresh)}</b>.{better && " 리셋이 나아요."}</p>
              </div>
              <LuckPanel luck={luck} />
              <GotPanel lines={g.lines} />
            </div>
          </div>
          <Ways
            title="코인 교환소" have={g.coin} unit="코인" onPick={exchange}
            items={theme.coins.map((c, i) => ({ n: c.n, name: c.name, mean: c.sn === null ? null : meanOf(c.sn), left: c.limit ? c.limit - (g.used[i] ?? 0) : null }))}
          />
        </div>
        {/* button은 내용을 세로 가운데에 놓아 긴 무대에서 화면 밖으로 나간다. Enter·Space는 stage.onKey가 받는다. */}
        <div role="button" ref={cineRef} data-over tabIndex={-1} aria-hidden={!g.cine} aria-label="건너뛰기" onClick={stage.skip} className={cx(s.cine, g.cine && s.on, g.cine?.burst && s.burst, g.cine?.k === "SSS" && s.top)} style={g.cine ? tint(GRADE_COLOR[g.cine.k]) : undefined}>
          {g.cine && (
            <span className={s.film} data-cine>
              {FLAKES.map((f, i) => <Flake key={i} style={f} />)}
              {g.cine.burst ? (
                <>
                  <span className={s.rays} /><span className={s.ring} />
                  {g.cine.k === "SSS" && CORNERS.map((f, i) => <Flake key={`c${i}`} style={f} />)}
                  <strong>{g.cine.k}</strong>
                </>
              ) : <span className={s.big}><Ribbons /><BoxBody /><span className={s.light} /><BoxLid className={s.lid} /></span>}
              <span className={s.flash} />
            </span>
          )}
        </div>
        <Sheet stage={stage} shop={theme.name} />
        <canvas className={s.front} />
      </div>
    </>
  );
}

const coinItem = (name: string): ItemKind => (name.includes("BP 카드") ? "bp" : name.includes("쿠폰") ? "coupon" : "box");
/** 고르는 창 옆: 코인으로 바꿀 수 있는 것 */
function CoinList({ theme, have, used }: { theme: BoardTheme; have: number; used: Record<number, number> }) {
  return (
    <div className={s.side}>
      <p>프리미엄 코인은 코인 교환소에서 아이템으로 바꿔요<b>보유 프리미엄 코인 {have}개</b></p>
      <ul>
        {theme.coins.map((c, i) => (
          <li key={c.n} className={cx((used[i] ?? 0) >= (c.limit ?? Infinity) && s.gone)}>
            <ItemImg kind={coinItem(c.name)} /><b>코인 {c.n}개</b><span>{c.name}</span>{c.limit && <small>{c.limit}회 제한</small>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 판 만들기: 자리마다 선수팩/BP 카드를 먼저 고른다. */
function Setup({ game, picks, onPick, onMake }: { game: Game; picks: Pick[]; onPick: (i: number, p: Pick) => void; onMake: () => void }) {
  return (
    <div className={s.setup}>
      <h3>먼저 받을 보상을 골라요</h3>
      {game.slots.map((k, i) => {
        const { pack, bp } = gradeOf(game, k);
        const no = i - game.slots.indexOf(k) + 1;
        const many = game.slots.filter((x) => x === k).length > 1;
        return (
          <div key={i} className={s.slot} style={tint(GRADE_COLOR[k])} role="group" aria-label={many ? `${k} ${no}번 자리` : k}>
            <b>{k}{many && <small>{no}</small>}</b>
            {([["pack", "선수팩 상자", pack!], ["bp", "BP 카드", bp]] as const).map(([v, name, sn]) => (
              <button key={v} type="button" className={s.opt} aria-pressed={picks[i] === v} onClick={() => onPick(i, v)}>
                <span>{name}<small>{hintOf(sn)}</small></span>
                <b><small>평균</small> {bigNum(meanOf(sn))}</b>
              </button>
            ))}
          </div>
        );
      })}
      <p className={s.fixed}>
        {game.grades.filter((x) => x.packs !== null).map(({ k, cells, packs }) => (
          <span key={k}><b style={{ color: GRADE_COLOR[k] }}>{k}</b> {packs! > 0 && `선수팩 ${packs}칸 · `}BP 카드 {cells - packs!}칸</span>
        ))}
      </p>
      <button type="button" data-main className={cx(s.act, s.pri, s.make)} disabled={picks.includes(null)} onClick={onMake}>게임판 만들기</button>
    </div>
  );
}
