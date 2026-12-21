import { poolMean, type Pool } from "./value";

// FC 하나 넣으면 살 목록 하나(docs/shop-audit.md 7-1, 목업 .claude/mockups/shop-v3.html의 recommend·badLuck).
// 사람들은 맨 위대로 산다: 판매 끝난 상품, 구매 제한을 넘는 개수, 오래된 값은 절대 넣지 않는다. 단위는 BP·FC.

/** 화면에 넘기는 웹샵 상품 하나. mean = 1개 평균(BP). parts = badLuck에서 뽑을 구성품(q는 20등분 값, 없으면 평균). */
export type Item = {
  pid: number;
  name: string;
  fc: number;
  lim: number | null;
  per: "계정" | "월" | null;
  until: string | null;
  img: string | null;
  mean: number;
  parts: { q: number[] | null; mean: number; k: number }[];
  /** 묶음으로 사야 값이 나는 구성품(흥부 하우스·설탕 단지): 1개에 든 개수 */
  pool: { key: number; pool: Pool; n: number } | null;
  est: boolean;
  low: boolean;
  /** 이 상품 값을 정한 선수 가치 중 가장 오래된 시각(ISO) */
  at: string;
};

/** 이보다 오래된 값으로는 추천하지 않는다(매주 목요일 갱신 + 하루 여유). */
export const STALE_DAYS = 8;
// shortcut: 추정이 섞인 상품은 고를 때만 평균을 5% 깎는다(비슷하면 확정값 쪽) — 판 14칸·26KB ALL 확률이 공개되면 0으로.
export const EST_DISCOUNT = 0.05;
// shortcut: 1 FC당 1만 BP 미만(TP6530·BP 카드 1만)은 남는 FC로 사는 복권이라 추천에서 뺀다. 순위 표에는 보인다.
export const MIN_BP_PER_FC = 1e4;
const U = 10; // 웹샵 가격 최대공약수

const fresh = (it: Item, now: Date) => now.getTime() - new Date(it.at).getTime() <= STALE_DAYS * 864e5;
export const onSale = (items: Item[], now: Date) => items.filter((it) => it.mean > 0 && (!it.until || new Date(it.until) > now) && fresh(it, now));
export const buyable = (items: Item[], now: Date) => onSale(items, now).filter((it) => it.mean / it.fc >= MIN_BP_PER_FC);

export type Pick = { it: Item; k: number; mean: number };
type Opt = { cost: number; score: number; picks: Pick[] };

/** 묶음 배낭. 상품마다 0~min(구매 제한, 예산)개, 같은 묶음(pool) 상품은 개수를 합쳐 평균을 낸다. 같은 점수면 덜 쓰는 쪽. */
export function recommend(budget: number, items: Item[]) {
  const B = Math.floor(Math.max(0, budget) / U);
  const disc = (it: Item) => (it.est ? 1 - EST_DISCOUNT : 1);
  const maxK = (it: Item, left: number) => Math.min(it.lim ?? Infinity, Math.floor(left / (it.fc / U)));
  const slots: Opt[][] = [];
  for (const it of items.filter((x) => !x.pool)) {
    const opts: Opt[] = [];
    for (let k = 1; k <= maxK(it, B); k++) opts.push({ cost: (k * it.fc) / U, score: k * it.mean * disc(it), picks: [{ it, k, mean: k * it.mean }] });
    slots.push(opts);
  }
  const groups = new Map<number, Item[]>(); // 화면으로 넘어오면 객체가 복사되므로 구성품 sn(key)으로 묶는다
  for (const it of items) if (it.pool) groups.set(it.pool.key, [...(groups.get(it.pool.key) ?? []), it]);
  for (const g of groups.values()) {
    const pool = g[0].pool!.pool;
    const opts: Opt[] = [];
    const walk = (i: number, cost: number, ks: number[]) => {
      if (i === g.length) {
        const n = ks.reduce((s, k, j) => s + k * g[j].pool!.n, 0);
        if (!n) return;
        const m = poolMean(pool, n);
        const picks = ks.flatMap((k, j) => (k ? [{ it: g[j], k, mean: (m * k * g[j].pool!.n) / n }] : []));
        opts.push({ cost, score: m * Math.min(...picks.map((p) => disc(p.it))), picks });
        return;
      }
      for (let k = 0; k <= maxK(g[i], B - cost); k++) walk(i + 1, cost + (k * g[i].fc) / U, [...ks, k]);
    };
    walk(0, 0, []);
    slots.push(opts);
  }
  let dp = new Float64Array(B + 1);
  const choice: Int32Array[] = [];
  for (const opts of slots) {
    const nd = Float64Array.from(dp), ch = new Int32Array(B + 1).fill(-1);
    opts.forEach((o, i) => {
      for (let b = o.cost; b <= B; b++) {
        const v = dp[b - o.cost] + o.score;
        if (v > nd[b] * (1 + 1e-12) + 1e-9) {
          nd[b] = v;
          ch[b] = i;
        }
      }
    });
    choice.push(ch);
    dp = nd;
  }
  let b = 0;
  for (let i = 1; i <= B; i++) if (dp[i] > dp[b] * (1 + 1e-12) + 1e-9) b = i;
  const used = b * U, picks: Pick[] = [];
  for (let i = slots.length - 1; i >= 0; i--) {
    const j = choice[i][b];
    if (j >= 0) {
      picks.unshift(...slots[i][j].picks);
      b -= slots[i][j].cost;
    }
  }
  return { picks, mean: picks.reduce((s, p) => s + p.mean, 0), used, left: Math.max(0, Math.floor(budget)) - used };
}

/** 운 나쁠 때 = 모의 2만 번의 하위 10%. 고정 시드라 같은 입력이면 같은 값. 묶음은 박씨·설탕을 실제로 세어 짝을 맞춘다. */
export function badLuck(picks: { it: Item; k: number }[]) {
  let s = 12345;
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const draw = (q: number[] | null, m: number) => (q ? q[Math.floor(rnd() * 20)] : m);
  const counts = new Map<number, number>(), pools = new Map<number, Pool>();
  for (const { it, k } of picks) if (it.pool) {
    counts.set(it.pool.key, (counts.get(it.pool.key) ?? 0) + k * it.pool.n);
    pools.set(it.pool.key, it.pool.pool);
  }
  const n = 20000, xs = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (const { it, k } of picks) if (!it.pool) for (let j = 0; j < k; j++) for (const p of it.parts) for (let c = 0; c < p.k; c++) v += draw(p.q, p.mean);
    for (const [key, cnt] of counts) {
      const pool = pools.get(key)!;
      if (pool.kind === "houses") {
        let seeds = 0;
        for (let h = 0; h < cnt; h++) if (rnd() < pool.seedP) seeds++; else v += draw(pool.pack.q, pool.pack.mean);
        for (let d = 0; d < Math.floor(seeds / 2); d++) v += draw(pool.dae.q, pool.dae.mean);
      } else {
        let halves = 0;
        for (let j = 0; j < cnt; j++) {
          let u = rnd(), t = 0;
          for (const [a, q] of pool.jar) if (u < (t += q)) { halves += a; u = 2; }
        }
        const runs = Math.floor(halves / 2 / pool.per);
        for (let r = 0; r < runs; r++) v += draw(pool.cake.q, pool.cake.mean);
        v += (halves / 2 - runs * pool.per) * pool.swap;
      }
    }
    xs[i] = v;
  }
  xs.sort();
  return xs[Math.floor(n * 0.1)];
}
