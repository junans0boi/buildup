import { PRODUCTS, type Product } from "./data";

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
