import type { ListRow, ProbRow, ProbTable } from "./parse";

// 팩 가치 계산(순수 함수). 근거: docs/shop-audit.md 4-2-1·6-1·9절, 참조 구현 .claude/mockups/shop-calc.js.
// TOP N 팩 = 대상 시즌을 합친 (카드 × 강화) 기준가 상위 N위, 순위마다 넥슨 확률표의 확률. 단위는 BP.

/** 누적 강화 OVR(1강 대비). 데이터센터 표시 OVR − CUM[강화] = 1강 OVR. */
export const CUM: Record<number, number> = { 1: 0, 2: 1, 3: 2, 4: 4, 5: 6, 6: 8, 7: 11, 8: 15, 9: 17, 10: 19, 11: 21, 12: 24, 13: 27 };

/** [가치, 확률] 목록. 확률 합 = 1 */
export type Dist = [number, number][];
/** 화면에 넘기는 요약: 평균과 20등분 값(5%, 10%, … 구간 가운데) */
export type Summary = { mean: number; q: number[] };

export const mean = (d: Dist) => d.reduce((s, [v, p]) => s + v * p, 0);

/** 정렬해 같은 값을 합치고, 점이 max보다 많으면 확률이 같은 구간으로 묶는다(구간 평균값으로, 평균은 그대로). */
export function compress(d: Dist, max = 600): Dist {
  const s = [...d].filter(([, p]) => p > 0).sort((a, b) => a[0] - b[0]);
  const tot = s.reduce((t, [, p]) => t + p, 0);
  if (!tot) return [[0, 1]];
  const merged: Dist = [];
  for (const [v, p] of s) {
    const last = merged.at(-1);
    if (last && last[0] === v) last[1] += p / tot;
    else merged.push([v, p / tot]);
  }
  if (merged.length <= max) return merged;
  const out: Dist = [];
  const edge = 1 / max;
  let acc = 0, w = 0;
  for (const [v, p] of merged) {
    acc += v * p;
    w += p;
    if (w >= edge - 1e-12) {
      out.push([acc / w, w]);
      acc = 0;
      w = 0;
    }
  }
  if (w > 0) out.push([acc / w, w]);
  return out;
}

export const fixed = (v: number): Dist => [[v, 1]];
/** 하나 뽑기: [가중치, 분포] */
export const mix = (parts: [number, Dist][]): Dist => {
  const tot = parts.reduce((s, [w]) => s + w, 0);
  return compress(parts.flatMap(([w, d]) => d.map(([v, p]) => [v, (p * w) / tot] as [number, number])));
};
/** 같이 받기(합) */
export function add(a: Dist, b: Dist): Dist {
  const out: Dist = [];
  for (const [x, p] of a) for (const [y, q] of b) out.push([x + y, p * q]);
  return compress(out);
}
/** k개 받기 */
export function times(d: Dist, k: number): Dist {
  let out = fixed(0), base = d;
  for (let n = k; n > 0; n >>= 1) {
    if (n & 1) out = add(out, base);
    if (n > 1) base = add(base, base);
  }
  return out;
}

export function summarize(d: Dist): Summary {
  const s = compress(d, Infinity);
  const q: number[] = [];
  let c = 0, i = 0;
  for (let k = 0; k < 20; k++) {
    const f = (k + 0.5) / 20;
    while (i < s.length - 1 && c + s[i][1] < f) c += s[i++][1];
    q.push(s[i][0]);
  }
  return { mean: mean(s), q };
}

/** 제목 "(8~11강, 118+)" → 강화 범위와 1강 OVR 하한. 강화가 없으면 null */
export function spec(title: string) {
  const m = title.match(/\((\d+)(?:~(\d+))?강(?:, (\d+)\+)?\)/);
  return m ? { ga: Number(m[1]), gb: Number(m[2] ?? m[1]), ovr: Number(m[3] ?? 0) } : null;
}

const RANK = /기준가 TOP \d+$/;
const NAMED = /^(.*) \((\d+)강\)$/;
export type Kind = "top" | "named" | "bp" | "jar" | "house" | "box";
export function kindOf(t: ProbTable): Kind {
  const r = t.rows;
  if (r.every((x) => RANK.test(x.item))) return "top";
  if (r.every((x) => x.grade === "BP")) return "bp";
  if (r.every((x) => x.grade && x.grade !== "BP" && NAMED.test(x.item))) return "named";
  if (r.every((x) => x.item.startsWith("눈꽃 설탕"))) return "jar";
  if (r.some((x) => /박씨/.test(x.item))) return "house";
  return "box";
}

/** TOP N 팩에 필요한 데이터센터 목록: 대상 시즌, 가장 높은 강화로 받고, 1강 OVR 하한 */
export function listNeed(t: ProbTable) {
  const sp = spec(t.title);
  if (!sp) return null;
  const seasons = (t.rows[0].grade ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return { seasons, grade: sp.gb, ovr: sp.ovr, ga: sp.ga, n: t.rows.reduce((s, r) => s + r.count, 0) };
}

/**
 * 목록(가장 높은 강화 gb의 가치 내림차순, done이면 끝까지 받음)에서 (카드 × 강화 ga~gb) 상위 n개 값.
 * 목록 바닥보다 높은 조합이 n개 이상이면 확정(enough). 모자라면 short만큼 마지막 값으로 채운다(하한).
 */
export function topValues(rows: ListRow[], need: { grade: number; ga: number; ovr: number; n: number }, done: boolean) {
  const { grade: gb, ga, ovr, n } = need;
  const vals: number[] = [];
  for (const c of rows) if (c.ovr - CUM[gb] >= ovr) for (let g = ga; g <= gb; g++) if (c.vals[g] > 0) vals.push(c.vals[g]);
  vals.sort((a, b) => b - a);
  const floor = done || !rows.length ? -1 : rows.at(-1)!.vals[gb];
  const sure = vals.filter((v) => v > floor).length;
  return { vals: vals.slice(0, n), enough: done || sure >= n, short: Math.max(0, n - (done ? vals.length : sure)) };
}

/** 순위 r(1부터, 확률표 순서) → 그 순위 값. 모자란 순위는 마지막 값. */
export function rankDist(t: ProbTable, vals: number[]): Dist {
  if (!vals.length) return fixed(0);
  const out: Dist = [];
  let i = 0;
  for (const r of t.rows) for (let k = 0; k < r.count; k++, i++) out.push([vals[Math.min(i, vals.length - 1)], r.pct / r.count / 100]);
  return compress(out);
}

/** 이름 목록 팩(134+·135+): 줄마다 (시즌, 이름, 강화) → 그 카드 그 강화 값. 목록에 없는 줄은 miss로 돌려준다. */
export function namedDist(t: ProbTable, rows: { season: string; row: ListRow }[]) {
  const by = new Map(rows.map((x) => [`${x.season}|${x.row.name}`, x.row]));
  const out: Dist = [];
  const miss: ProbRow[] = [];
  for (const r of t.rows) {
    const m = r.item.match(NAMED)!;
    const c = by.get(`${r.grade}|${m[1]}`);
    if (c) out.push([c.vals[Number(m[2])], r.pct / 100]);
    else miss.push(r);
  }
  return { dist: out.length ? compress(out) : fixed(0), miss };
}

/** BP 카드 이름 → BP ("BP 카드 6억", "[★] BP 카드 1.8억", "BP 카드 4000만") */
export function bpOf(name: string): number | null {
  const m = name.match(/BP 카드 ([\d.]+)(억|만)(?:\s*BP)?$/);
  return m ? Number(m[1]) * (m[2] === "억" ? 1e8 : 1e4) : null;
}

// ── 묶음으로 사야 값이 나는 구성품(docs/shop-audit.md 9·9-2절) ──

/** 흥부네 하우스: 한 채 = 박씨(seedP) 또는 선수팩. 박씨 2개 = 대박 상자 1개, 남는 박씨는 0. */
export type HousePool = { kind: "houses"; seedP: number; pack: Summary; dae: Summary };
/** 눈꽃 설탕 단지: 단지 1개 = 설탕(반 개 단위 halves). 설탕 per개 = 케이크 공방 1번, 남는 설탕은 개당 swap BP. */
export type JarPool = { kind: "jars"; jar: [number, number][]; cake: Summary; per: number; swap: number };
export type Pool = HousePool | JarPool;

/** n채 평균 = n × (1 − seedP) × 선수팩 평균 + E[⌊박씨 수/2⌋] × 대박 평균, 박씨 수 ~ 이항(n, seedP) */
export function houseMean(h: HousePool, n: number) {
  let pairs = 0, pk = Math.pow(1 - h.seedP, n);
  for (let k = 0; k <= n; k++) {
    if (k) pk *= ((n - k + 1) / k) * (h.seedP / (1 - h.seedP));
    pairs += Math.floor(k / 2) * pk;
  }
  return n * (1 - h.seedP) * h.pack.mean + pairs * h.dae.mean;
}

const jarMemo = new WeakMap<JarPool, Map<number, number>[]>();
/** n단지 평균 = Σ P(설탕 합) × (공방 횟수 × 공방 평균 + 남는 설탕 × swap) */
export function jarMean(j: JarPool, n: number) {
  const memo = jarMemo.get(j) ?? [new Map([[0, 1]])];
  jarMemo.set(j, memo);
  while (memo.length <= n) {
    const d = memo.at(-1)!, nd = new Map<number, number>();
    for (const [h, p] of d) for (const [a, q] of j.jar) nd.set(h + a, (nd.get(h + a) ?? 0) + p * q);
    memo.push(nd);
  }
  let e = 0;
  for (const [h, p] of memo[n]) {
    const s = h / 2, k = Math.floor(s / j.per);
    e += p * (k * j.cake.mean + (s - k * j.per) * j.swap);
  }
  return e;
}

export const poolMean = (p: Pool, n: number) => (p.kind === "houses" ? houseMean(p, n) : jarMean(p, n));
