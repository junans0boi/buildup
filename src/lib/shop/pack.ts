import type { ProbTable } from "./parse";
import { bpOf, compress, fixed, kindOf, mix, poolMean, summarize, times, add, type Dist, type Pool, type Summary } from "./value";

// 확률표를 따라 내려가며 구성품 하나(sn)의 가치를 정한다. 선수 팩(TOP N·이름 목록) 값은 수집기가 데이터센터에서 받아 leaves로 넘긴다.

/** 설탕 12개 = [클래식] 케이크 공방 1번, 설탕 1개 = BP 카드 4,000만(웹샵 설명, 2027-01-07까지). */
export const SUGAR_PER = 12;
export const SUGAR_SWAP = 4e7;
// shortcut: 공방 판 14칸(3★ 1칸, 2★ 3종 3칸씩, 1★ 4칸, 사용자 게임 화면)을 같은 확률로 본다(넥슨 미공개) — 칸 확률이 공개되면 바꾼다.
const BOARD: [RegExp, number][] = [[/^\[클래식\] 3★/, 1], [/^\[클래식\] 2★/, 3], [/^\[클래식\] 1★/, 4]];
const BOARD_CELLS = 14;
/** 박씨 2개로 여는 대박 상자 제목 */
const DAEBAK = /\[박씨 2개\].*대박/;

export type Leaf = { dist: Dist; low: boolean };
export type Value = { dist: Dist | null; pool: Pool | null; est: boolean; low: boolean; missing: string[] };

/** 이름 맞추기: 앞의 [★★] 표시와 공백 차이는 무시한다. */
export const norm = (s: string) => s.replace(/^(\[★+\]\s*)+/, "").replace(/\s+/g, " ").trim();

/** [sn, 제목] 목록으로 이름 찾기. 같은 이름이 여러 번 나오면 sn이 가장 큰(최신) 것. */
export function nameIndex(list: [number, string][]) {
  const sorted = [...list].sort((a, b) => b[0] - a[0]);
  const by = new Map<string, number>();
  for (const [sn, t] of sorted) if (!by.has(norm(t))) by.set(norm(t), sn);
  return {
    snOf: (name: string) => by.get(norm(name)) ?? null,
    find: (re: RegExp) => [...by.entries()].filter(([t]) => re.test(t)).map(([, sn]) => sn),
  };
}

/** 웹샵 구성품 중 값이 없는 것(이벤트 코인) */
export const isCoin = (name: string) => /코인$/.test(name);

export interface PackCtx {
  table(sn: number): ProbTable | undefined;
  /** 이름 → sn(최신). 없으면 null */
  snOf(name: string): number | null;
  /** 제목이 re에 맞는 sn들(최신 먼저) */
  find(re: RegExp): number[];
  leaf(sn: number): Leaf | undefined;
}

/** 26KB ALL처럼 강화별 확률이 비공개라 칸을 같은 확률로 센 팩은 추정 */
const estTitle = (t: string) => /Top Price ALL/.test(t) && /동일 ?확률/.test(t);

export function packValue(sn: number, ctx: PackCtx, seen = new Set<number>()): Value {
  const t = ctx.table(sn);
  const fail = (why: string): Value => ({ dist: null, pool: null, est: false, low: false, missing: [why] });
  if (!t) return fail(`확률표 없음 ${sn}`);
  if (seen.has(sn)) return fail(`확률표 순환 ${sn}`);
  seen = new Set(seen).add(sn);
  const kind = kindOf(t);
  if (kind === "top" || kind === "named") {
    const l = ctx.leaf(sn);
    return l ? { dist: l.dist, pool: null, est: estTitle(t.title), low: l.low, missing: [] } : fail(`선수 가치 없음 ${t.title}`);
  }
  if (kind === "bp") return { dist: mix(t.rows.map((r) => [r.pct, fixed(Number(r.item))])), pool: null, est: false, low: false, missing: [] };

  // 줄 하나 = 이름이 가리키는 다른 표(또는 BP 카드) × 개수
  const row = (item: string, count: number): Value => {
    const child = ctx.snOf(item);
    if (child !== null) {
      const v = packValue(child, ctx, seen);
      return v.dist ? { ...v, dist: count === 1 ? v.dist : times(v.dist, count) } : v;
    }
    const bp = bpOf(norm(item));
    return bp !== null ? { dist: fixed(bp * count), pool: null, est: false, low: false, missing: [] } : fail(`구성품 이름 모름 ${item}`);
  };

  if (kind === "jar") {
    // 줄마다 설탕 수(반 개 단위). "1개 + 1/2개" 같은 줄은 안쪽 표에서 센다.
    const halvesOf = (item: string, count: number): number | null => {
      if (item === "눈꽃 설탕") return 2 * count;
      if (item === "눈꽃 설탕 1/2개") return count;
      const c = ctx.snOf(item), ct = c !== null ? ctx.table(c) : undefined;
      if (!ct) return null;
      const hs = ct.rows.map((r) => halvesOf(r.item, r.count));
      return hs.every((h) => h !== null) ? count * hs.reduce((s, h) => s + h!, 0) : null;
    };
    const jar = t.rows.map((r) => [halvesOf(r.item, r.count), r.pct / 100] as [number | null, number]);
    if (jar.some(([h]) => h === null)) return fail(`설탕 수 모름 ${t.title}`);
    const cells: [number, Dist][] = [];
    const missing: string[] = [];
    let low = false;
    for (const [re, k] of BOARD)
      for (const c of ctx.find(re)) {
        const v = packValue(c, ctx, seen);
        if (!v.dist) missing.push(...v.missing);
        else {
          cells.push([k, v.dist]);
          low ||= v.low;
        }
      }
    if (missing.length || cells.reduce((s, [k]) => s + k, 0) !== BOARD_CELLS) return { ...fail(`케이크 공방 판 ${BOARD_CELLS}칸을 못 맞춤`), missing: missing.length ? missing : [`케이크 공방 판 ${BOARD_CELLS}칸을 못 맞춤`] };
    const pool: Pool = { kind: "jars", jar: jar as [number, number][], cake: summarize(mix(cells)), per: SUGAR_PER, swap: SUGAR_SWAP };
    return { dist: null, pool, est: true, low, missing: [] };
  }

  if (kind === "house") {
    const seed = t.rows.find((r) => /박씨/.test(r.item))!;
    const others = t.rows.filter((r) => r !== seed);
    const parts = others.map((r) => row(r.item, r.count));
    const dae = ctx.find(DAEBAK).filter((s) => s !== sn)[0];
    const dv = dae !== undefined ? packValue(dae, ctx, seen) : fail("박씨 대박 상자 확률표 없음");
    const missing = [...parts.flatMap((p) => p.missing), ...dv.missing];
    if (missing.length || !dv.dist) return { ...fail(""), missing };
    const pack = summarize(mix(parts.map((p, i) => [others[i].pct, p.dist!])));
    const pool: Pool = { kind: "houses", seedP: seed.pct / 100, pack, dae: summarize(dv.dist) };
    return { dist: null, pool, est: parts.some((p) => p.est) || dv.est, low: parts.some((p) => p.low) || dv.low, missing: [] };
  }

  // 상자: 확률 100%인 줄은 모두 받고, 나머지 줄은 하나를 뽑는다.
  const vs = t.rows.map((r) => row(r.item, r.count));
  const missing = vs.flatMap((v) => v.missing);
  if (missing.length || vs.some((v) => v.pool)) return { ...fail(""), missing: missing.length ? missing : [`묶음 구성품이 상자 안에 있음 ${t.title}`] };
  const always = t.rows.map((r, i) => (r.pct >= 99.999 ? vs[i].dist! : null)).filter((d): d is Dist => d !== null);
  const pick = t.rows.map((r, i) => [r.pct, vs[i].dist!] as [number, Dist]).filter(([p]) => p < 99.999);
  let dist = pick.length ? mix(pick) : fixed(0);
  for (const d of always) dist = add(dist, d);
  return { dist: compress(dist), pool: null, est: vs.some((v) => v.est), low: vs.some((v) => v.low), missing: [] };
}

/** 저장·화면용: 구성품 1개 값. 묶음 구성품은 1개 평균만 mean에 둔다. */
export function stored(v: Value): { mean: number; q: number[] | null; pool: Pool | null } | null {
  if (v.pool) return { mean: poolMean(v.pool, 1), q: null, pool: v.pool };
  if (!v.dist) return null;
  const s: Summary = summarize(v.dist);
  return { mean: s.mean, q: s.q, pool: null };
}
