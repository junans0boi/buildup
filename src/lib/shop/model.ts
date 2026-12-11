import { PRODUCTS, type Product, type ShopItem } from "./data";

/** p: 이 줄 전체 확률(0~1, 개수 x 1개당 확률), v: 아이템 1개 가치(BP), known: 가치를 알고 있는지 */
export type Outcome = { p: number; v: number; known: boolean };
/** 사용자가 넣은 가치(BP). 키는 `${sn}:${줄 번호}` */
export type Values = Record<string, number | undefined>;

export const bySn = (sn: number) => PRODUCTS.find((p) => p.sn === sn);

/** 줄마다 확률과 가치. 가치는 사용자 입력 > 정해진 BP > 안에 든 상품의 기댓값 순. 모르면 0으로 두고 known=false. */
export function outcomes(product: Product, values: Values): Outcome[] {
  return product.rows.map((r, i) => {
    const p = (r.count * r.percent) / 100;
    const input = values[`${product.sn}:${i}`];
    if (input !== undefined) return { p, v: input, known: true };
    if (r.bp !== undefined) return { p, v: r.bp, known: true };
    const inner = r.ref !== undefined ? bySn(r.ref) : undefined;
    if (inner) {
      const o = outcomes(inner, values);
      return { p, v: expectedValue(o), known: o.every((x) => x.known) };
    }
    return { p, v: 0, known: false };
  });
}

/** 기댓값 = Σ(확률 x 가치) */
export const expectedValue = (o: Outcome[]) => o.reduce((s, x) => s + x.p * x.v, 0);

/** FC 1개당 BP. 가격이 없으면 null */
export const perFc = (ev: number, fc: number) => (fc > 0 ? ev / fc : null);

/** 확률 p(0~1)인 결과를 n번 열어 한 번 이상 얻을 확률 */
export const atLeastOnce = (p: number, n: number) => 1 - (1 - p) ** Math.max(0, Math.floor(n));

/** 최소 보장: 가장 낮은 가치와 그게 나올 확률(꽝 확률) */
export function floor(o: Outcome[]) {
  const min = Math.min(...o.map((x) => x.v));
  return { min, p: o.filter((x) => x.v === min).reduce((s, x) => s + x.p, 0) };
}

/** 가치가 t 이상 나올 확률 */
export const chanceAtLeast = (o: Outcome[], t: number) => o.filter((x) => x.v >= t).reduce((s, x) => s + x.p, 0);

/** 웹샵 상품 1개의 기댓값. 구성품 = 확률표가 있는 상품이면 그 기댓값 × 개수, 확률표가 없는 이벤트 코인은 0.
 * 값을 모르는 구성품이 있으면 known=false(추천에서 뺀다). own: 사용자가 넣은 1개 가치가 있으면 그 값을 쓴다. */
export function itemValue(item: ShopItem, values: Values, own?: number) {
  if (own !== undefined) return { ev: own, known: true, missing: [] as string[] };
  let ev = 0;
  const missing: string[] = [];
  for (const part of item.parts) {
    if (part.sn === undefined) continue;
    const p = bySn(part.sn);
    const o = p ? outcomes(p, values) : [];
    if (!p || !o.every((x) => x.known)) missing.push(part.name);
    else ev += part.qty * expectedValue(o);
  }
  return { ev, known: missing.length === 0, missing };
}

export type Choice = { fc: number; ev: number; max?: number };
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** 보유 FC 안에서 기댓값 합이 가장 큰 조합(묶음 배낭 문제, 개수 제한은 2의 거듭제곱으로 쪼갠다). counts[i]는 i번 상품 개수. */
export function bestBasket(items: Choice[], budget: number) {
  const counts = items.map(() => 0);
  const ok = items.map((it) => it.fc > 0 && it.ev > 0 && Number.isFinite(it.ev));
  const unit = items.reduce((g, it, i) => (ok[i] ? gcd(g, it.fc) : g), 0) || 1;
  const cap = Math.max(0, Math.floor(budget / unit));
  const chunks: { i: number; k: number; w: number; v: number }[] = [];
  items.forEach((it, i) => {
    if (!ok[i]) return;
    let left = Math.min(it.max ?? Infinity, Math.floor(budget / it.fc));
    for (let k = 1; left > 0; k *= 2) {
      const take = Math.min(k, left);
      chunks.push({ i, k: take, w: (take * it.fc) / unit, v: take * it.ev });
      left -= take;
    }
  });
  const best = new Float64Array(cap + 1);
  const took = chunks.map(() => new Uint8Array(cap + 1));
  chunks.forEach((c, j) => {
    for (let b = cap; b >= c.w; b--) {
      const v = best[b - c.w] + c.v;
      if (v > best[b] + 1e-6) { best[b] = v; took[j][b] = 1; }
    }
  });
  for (let j = chunks.length - 1, b = cap; j >= 0; j--) {
    if (took[j][b]) { counts[chunks[j].i] += chunks[j].k; b -= chunks[j].w; }
  }
  const fc = counts.reduce((s, n, i) => s + n * items[i].fc, 0);
  const ev = counts.reduce((s, n, i) => s + n * items[i].ev, 0);
  return { counts, fc, ev };
}
