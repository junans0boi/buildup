// 스페셜 상점 연습의 테마(값)와 순수 로직. 근거: docs/special-shop.md.
// 새 이벤트가 나오면 THEMES에 한 덩어리를 더하고 special-data.json에 확률표·선수 가치를 채운다. 화면 코드는 kind(board/box)로 고른다.
import { seededRng, type Rng } from "../enhance/model";
import raw from "./special-data.json";

/* ── 확률표와 선수 가치 ── */

/** [상자 번호 또는 값("70000000", "1.5 배"), 개수, 확률%] */
type Row = [number | string, number, number];
interface Table {
  n: string;
  x?: Row[];
  /** 기준가 TOP N 팩: 시즌 s × 강화 a~b, 1강 OVR o 이상. r = 순위별 [확률%, 그 확률인 순위 수] */
  s?: string[];
  a?: number;
  b?: number;
  o?: number;
  r?: [number, number][];
}
/** [spid, 이름, 시즌, 1강 OVR, 1~11강 가치(만 BP)] */
type CardRow = [number, string, string, number, number[]];
const { at, C, T } = raw as unknown as { at: string; C: CardRow[]; T: Record<string, Table> };
/** 선수 가치를 받은 날 "12.23" */
export const VALUES_AT = `${+at.slice(5, 7)}.${+at.slice(8, 10)}`;

export type Got =
  | { spid: number; name: string; season: string; lv: number; v: number; rank: number; of: number }
  | { spid: null; v: number };
export const gotName = (x: Got) => (x.spid === null ? "BP 카드" : `${x.season} ${x.name} ${x.lv}강`);
export const sumOf = (a: readonly Got[]) => a.reduce((s, x) => s + x.v, 0);

const table = (sn: number) => {
  const t = T[sn];
  if (!t) throw new Error(`확률표 ${sn} 없음`);
  return t;
};
export const rowsOf = (sn: number) => table(sn).x ?? [];
/** 괄호 안 금액 범위("7.5억~15억") 또는 마지막 대괄호("DR 11강 기회") */
export const hintOf = (sn: number) => (/\(([^)]*)\)/.exec(table(sn).n) ?? /\[([^\]]*)\][^[]*$/.exec(table(sn).n))?.[1] ?? "";
export const shortName = (sn: number) =>
  table(sn).n.replace(/^\[열쇠 \d+개\](\[1등급\])? ?/, (_, a) => (a ? "1등급 " : "")).replace(/ 포함/g, "").replace(/Top Price/gi, "TOP");

/** 대상 시즌 × 강화 범위를 가치순으로 한 줄로 세운 상위 N위 */
const topMemo = new Map<number, [card: number, lv: number, v: number][]>();
function topOf(sn: number) {
  const hit = topMemo.get(sn);
  if (hit) return hit;
  const { s = [], a = 1, b = 1, o = 0, r = [] } = table(sn);
  const all: [number, number, number][] = [];
  C.forEach(([, , season, ovr, v], i) => {
    if (!s.includes(season) || ovr < o) return;
    for (let g = a; g <= b; g++) if (v[g - 1] > 0) all.push([i, g, v[g - 1] * 1e4]);
  });
  const top = all.sort((x, y) => y[2] - x[2] || x[0] - y[0] || x[1] - y[1]).slice(0, r.reduce((n, x) => n + x[1], 0));
  topMemo.set(sn, top);
  return top;
}
/** 줄마다 100%면 전부 받는 묶음 상자 */
const isBundle = (x: Row[]) => x.every((r) => r[2] === 100);

const meanMemo = new Map<number, number>();
/** 상자 하나의 평균 BP */
export function meanOf(sn: number): number {
  const hit = meanMemo.get(sn);
  if (hit !== undefined) return hit;
  const { r, x = [] } = table(sn);
  let e = 0;
  if (r) {
    const top = topOf(sn);
    let k = 0;
    for (const [p, n] of r) for (let i = 0; i < n; i++) e += (p / 100) * top[k++][2];
  } else {
    for (const [c, n, p] of x) e += (typeof c === "number" ? meanOf(c) : +c) * n * (isBundle(x) ? 1 : p / 100);
  }
  meanMemo.set(sn, e);
  return e;
}

/** 확률로 줄 하나를 뽑는다. */
export function pickRow<R>(rows: readonly R[], percent: (r: R) => number, rng: Rng): R {
  let x = rng() * rows.reduce((s, r) => s + percent(r), 0);
  for (const r of rows) if ((x -= percent(r)) < 0) return r;
  return rows[rows.length - 1];
}
export const pickItem = (sn: number, rng: Rng) => pickRow(rowsOf(sn), (r) => r[2], rng)[0] as number;

/** 상자를 끝까지 연다. */
export function draw(sn: number, rng: Rng): Got[] {
  const { r, x = [] } = table(sn);
  if (r) {
    let u = rng() * r.reduce((s, [p, n]) => s + p * n, 0);
    let k = 0;
    for (const [p, n] of r) {
      if (u < p * n) { k += Math.min(n - 1, Math.floor(u / p)); break; }
      u -= p * n;
      k += n;
    }
    const top = topOf(sn);
    k = Math.min(k, top.length - 1);
    const [i, lv, v] = top[k];
    return [{ spid: C[i][0], name: C[i][1], season: C[i][2], lv, v, rank: k + 1, of: top.length }];
  }
  const open = ([c, n]: Row): Got[] =>
    Array.from({ length: n }, (): Got[] => (typeof c === "number" ? draw(c, rng) : [{ spid: null, v: +c }])).flat();
  return isBundle(x) ? x.flatMap(open) : open(pickRow(x, (q) => q[2], rng));
}

/** 복사기 표: "1.5 배"·"80개" → [숫자, 확률%] */
export const copyTable = (sn: number) => rowsOf(sn).map(([t, , p]) => [parseFloat(String(t)), p] as const);
export const tableMean = (t: readonly (readonly [number, number])[]) => t.reduce((s, [v, p]) => s + (v * p) / 100, 0);
export const rollTable = (t: readonly (readonly [number, number])[], rng: Rng) => pickRow(t, (r) => r[1], rng)[0];

/* ── 테마 ── */

export interface Offer {
  q: number;
  fc: number;
  /** 구매 제한과 이름("할인") */
  max?: number;
  tag?: string;
  /** 이 번호의 상품이 다 팔려야 보인다 */
  after?: number;
}
export type GradeName = "SSS" | "SS" | "S" | "A" | "B";
export const GRADE_ORDER: GradeName[] = ["B", "A", "S", "SS", "SSS"];
export const GRADE_COLOR: Record<GradeName, string> = { SSS: "#FF4FA3", SS: "#B07CFF", S: "#35E0AC", A: "#FF9F2E", B: "#5CCB52" };
export interface Grade {
  k: GradeName;
  cells: number;
  pack: number | null;
  bp: number;
  /** 선수팩 칸 수. null이면 판을 만들기 전에 선수팩/BP 카드를 고른다. */
  packs: number | null;
  coin: number;
}
export interface Game {
  name: string;
  grades: Grade[];
  /** 미리 고르는 자리. 같은 등급이 여러 자리면 칸을 똑같이 나눈다(일반 SSS 3칸씩은 추정). */
  slots: GradeName[];
  offers: Offer[];
}
interface ThemeBase {
  id: string;
  name: string;
  /** 확률·가격을 가져온 넥슨 이벤트 이름과 확인한 날 */
  nexon: string;
  checked: string;
  note?: string;
}
export interface BoardTheme extends ThemeBase {
  kind: "board";
  games: Game[];
  /** games[0]을 every번 할 때마다 bonus 중 하나 */
  every: number;
  bonus: { k: GradeName; fc?: number; tickets?: number }[];
  coins: { n: number; name: string; sn: number | null; limit?: number; copy?: { stake: number; sn: number } }[];
}
export interface BoxTheme extends ThemeBase {
  kind: "box";
  unit: string;
  offers: Offer[];
  /** restart: 부스트 상자에서 이 열쇠가 나온 뒤 게이지가 다시 시작하는 칸(일부 추정) */
  keys: { k: number; percent: number; color: string; /** 등급: [화면 이름, 개봉 글자] */ grade: [string, string]; restart: number }[];
  full: number;
  mult: number[];
  copySn: number;
  exchange: {
    k: number;
    name: string;
    sn: number;
    /** 둘 중 하나 고르기 + 복사기에 거는 열쇠 */
    copy?: number;
    /** 셋째 줄(BP 카드)이 나오면: 고정 BP 카드로 바꾸기(cheer, 2번) 또는 열쇠 up개를 더 내고 둘째 줄 */
    second?: { cheer: number; up: number };
  }[];
}

export const CHEERS = 2;
export const WINTER: BoardTheme = {
  kind: "board", id: "winter", name: "겨울 선물방", nexon: "루돌프의 비밀 상점", checked: "12.23",
  games: [
    {
      name: "스페셜",
      grades: [
        { k: "SSS", cells: 1, pack: 25905, bp: 25901, packs: null, coin: 15 },
        { k: "SS", cells: 2, pack: 25906, bp: 25900, packs: null, coin: 5 },
        { k: "S", cells: 6, pack: 25907, bp: 25899, packs: 3, coin: 3 },
        { k: "A", cells: 10, pack: 25908, bp: 25898, packs: 5, coin: 2 },
        { k: "B", cells: 30, pack: null, bp: 25897, packs: 0, coin: 1 },
      ],
      slots: ["SSS", "SS", "SS"],
      offers: [{ q: 1, fc: 1900, max: 10, tag: "할인" }, { q: 1, fc: 2100, after: 0 }, { q: 4, fc: 7500 }, { q: 8, fc: 14900 }],
    },
    {
      name: "일반",
      grades: [
        { k: "SSS", cells: 9, pack: 25909, bp: 25896, packs: null, coin: 0 },
        { k: "A", cells: 40, pack: null, bp: 25895, packs: 0, coin: 0 },
      ],
      slots: ["SSS", "SSS", "SSS"],
      offers: [{ q: 1, fc: 990 }, { q: 5, fc: 4950 }],
    },
  ],
  every: 7,
  bonus: [{ k: "S" }, { k: "SS", fc: 1400 }, { k: "SSS", tickets: 4 }],
  coins: [
    { n: 160, name: "황금 리본 상자", sn: 25910, copy: { stake: 80, sn: 25923 } },
    { n: 75, name: "은빛 리본 상자", sn: 25911 },
    { n: 45, name: "선수팩 80% 상자", sn: 25912, limit: 3, copy: { stake: 16, sn: 25924 } },
    { n: 20, name: "11강 또는 BP 반반 상자", sn: 25913, limit: 2 },
    { n: 15, name: "SSS BP 카드", sn: 25901 },
    { n: 5, name: "SS BP 카드", sn: 25900 },
    { n: 2, name: "수수료 40% 쿠폰", sn: null, limit: 1 },
    { n: 1, name: "B BP 카드", sn: 25897 },
  ],
};
export const VAULT: BoxTheme = {
  kind: "box", id: "vault", name: "DERBY 프리미엄 열쇠 상점", nexon: "DERBY 프리미엄 열쇠 상점", checked: "12.23", note: "배수가 붙는 시점은 일부 추정.",
  unit: "상자",
  offers: [{ q: 1, fc: 1590, max: 2, tag: "할인" }, { q: 4, fc: 7000 }, { q: 9, fc: 14900 }],
  keys: [
    { k: 800, percent: 0.02, grade: ["레전더리", "LEGENDARY"], color: "#FF006C", restart: 1 },
    { k: 20, percent: 2.5, grade: ["에픽", "EPIC"], color: "#9B3AFF", restart: 1 },
    { k: 3, percent: 50, grade: ["레어", "RARE"], color: "#248BFF", restart: 1 },
    { k: 1, percent: 47.48, grade: ["노멀", "NORMAL"], color: "#00C320", restart: 4 },
  ],
  full: 11,
  mult: [2, 3, 2, 3, 2, 3, 2, 5],
  copySn: 24899,
  exchange: [
    { k: 800, name: "프리미엄 더블 드로우", sn: 25730, copy: 200 },
    { k: 120, name: "더블 드로우", sn: 25732, copy: 30 },
    { k: 360, name: "프리미엄 세컨드 찬스", sn: 25731, second: { cheer: 25768, up: 90 } },
    { k: 60, name: "세컨드 찬스", sn: 25733, second: { cheer: 25769, up: 15 } },
    { k: 20, name: "베이직 세컨드 찬스", sn: 25734, second: { cheer: 25770, up: 5 } },
    { k: 1, name: "선수팩 또는 BP", sn: 25771 },
  ],
};
export const THEMES: (BoardTheme | BoxTheme)[] = [WINTER, VAULT];

/** 살 수 있는 상품만: 다 산 할인과 아직 안 열린 정가는 뺀다. */
export const offersNow = (offers: readonly Offer[], bought: readonly number[]) =>
  offers.flatMap((o, i) => {
    const left = o.max === undefined ? null : o.max - bought[i];
    if (left === 0 || (o.after !== undefined && bought[o.after] < offers[o.after].max!)) return [];
    return [{ ...o, i, left }];
  });

/* ── 판(board) ── */

export const CELLS = 49;
export type Pick = "pack" | "bp" | null;
export type Cell = { k: GradeName; sn: number };
export const gradeOf = (g: Game, k: GradeName) => g.grades.find((x) => x.k === k)!;

/** 49칸을 만들어 섞는다. 아직 안 고른 자리는 선수팩으로 센다. */
export function makeBag(g: Game, picks: readonly Pick[], rng: Rng): Cell[] {
  const bag = g.grades.flatMap(({ k, cells, pack, bp, packs }) => {
    const first = g.slots.indexOf(k);
    const per = cells / g.slots.filter((s) => s === k).length;
    return Array.from({ length: cells }, (_, i): Cell => {
      const asPack = packs === null ? picks[first + Math.floor(i / per)] !== "bp" : i < packs;
      return { k, sn: asPack && pack !== null ? pack : bp };
    });
  });
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}
export const bagMean = (cells: readonly Cell[]) => (cells.length ? cells.reduce((s, c) => s + meanOf(c.sn), 0) / cells.length : 0);

/** 코인 1개 값 = 코인 1개짜리 교환 상자의 평균(5·15개짜리도 같은 값이다). */
export const coinValue = (t: BoardTheme) => meanOf(t.coins.find((c) => c.n === 1)!.sn!);

/** 운 계산용 기록. cell은 같은 판(board)끼리 비복원으로, fixed는 따로 뽑는다. */
export type Entry =
  | { board: number; game: Game; picks: readonly Pick[]; coin: boolean }
  | { mean: number; sim: (rng: Rng) => number };
const paid = (t: BoardTheme, g: Game, c: Cell, coin: boolean, v: (sn: number) => number) => (coin ? gradeOf(g, c.k).coin * coinValue(t) : v(c.sn));

export const ledgerMean = (t: BoardTheme, led: readonly Entry[]) =>
  led.reduce((s, e) => {
    if ("mean" in e) return s + e.mean;
    const bag = makeBag(e.game, e.picks, () => 0);
    return s + bag.reduce((a, c) => a + paid(t, e.game, c, e.coin, meanOf), 0) / bag.length;
  }, 0);

export function simLedger(t: BoardTheme, led: readonly Entry[], rng: Rng): number {
  const bags = new Map<number, Cell[]>();
  let s = 0;
  for (const e of led) {
    if ("mean" in e) { s += e.sim(rng); continue; }
    if (!bags.has(e.board)) bags.set(e.board, makeBag(e.game, e.picks, rng));
    s += paid(t, e.game, bags.get(e.board)!.pop()!, e.coin, (sn) => sumOf(draw(sn, rng)));
  }
  return s;
}

/* ── 상자(box): 열쇠와 부스트 ── */

export interface Boost { gauge: number; turn: number }
export const NO_BOOST: Boost = { gauge: 0, turn: 0 };
export const multOf = (t: BoxTheme, turn: number) => t.mult[turn % t.mult.length];

/** 게이지가 full이면 이번 상자는 배수가 붙고 게이지가 다시 시작한다. */
export function openKey(t: BoxTheme, s: Boost, rng: Rng): { k: number; m: number; next: Boost } {
  const key = pickRow(t.keys, (x) => x.percent, rng);
  return s.gauge >= t.full
    ? { k: key.k, m: multOf(t, s.turn), next: { gauge: key.restart, turn: s.turn + 1 } }
    : { k: key.k, m: 1, next: { gauge: s.gauge + 1, turn: s.turn } };
}

/** n번 열 때 열쇠 평균. 부스트 상태 분포를 한 번씩 밀어 정확히 계산한다. */
export function keyMean(t: BoxTheme, n: number): number {
  const one = t.keys.reduce((s, x) => s + (x.k * x.percent) / 100, 0);
  const M = t.mult.length;
  const empty = () => Array.from({ length: t.full + 1 }, () => Array<number>(M).fill(0));
  let d = empty();
  d[0][0] = 1;
  let e = 0;
  for (; n > 0; n--) {
    const x = empty();
    d.forEach((row, g) => row.forEach((p, m) => {
      if (!p) return;
      if (g < t.full) { e += p * one; x[g + 1][m] += p; return; }
      e += p * one * t.mult[m];
      for (const k of t.keys) x[k.restart][(m + 1) % M] += (p * k.percent) / 100;
    }));
    d = x;
  }
  return e;
}
export function simKeys(t: BoxTheme, n: number, rng: Rng): number {
  let s = NO_BOOST;
  let sum = 0;
  while (n-- > 0) {
    const r = openKey(t, s, rng);
    sum += r.k * r.m;
    s = r.next;
  }
  return sum;
}

/* ── 내 운 ── */

const PEOPLE = 2000;
const BARS = 30;
/** 같은 횟수를 한 사람들과 비교. n이 크면 표본을 줄여(최소 300명) 화면이 멈추지 않게 한다. */
export function luckOf(got: number, n: number, sim: (rng: Rng) => number) {
  const size = Math.min(PEOPLE, Math.max(300, Math.floor(4e5 / n)));
  const rng = seededRng(99);
  const all = Array.from({ length: size }, () => sim(rng)).sort((a, b) => a - b);
  const share = (all.filter((x) => x > got).length + all.filter((x) => x === got).length / 2) / size;
  const lo = all[0];
  const hi = Math.max(all[Math.floor(size * 0.97)], lo + 1);
  const at = (v: number) => Math.min(BARS - 1, Math.max(0, Math.floor(((v - lo) / (hi - lo)) * BARS)));
  const bars = Array<number>(BARS).fill(0);
  for (const v of all) bars[at(v)]++;
  const max = Math.max(...bars);
  return {
    percent: Math.min(99, Math.max(1, Math.round(share * 100))),
    rank: Math.max(1, Math.round(share * PEOPLE)),
    bars: bars.map((x) => x / max),
    me: at(got),
  };
}
