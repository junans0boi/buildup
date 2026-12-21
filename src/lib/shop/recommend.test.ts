import { describe, expect, it } from "vitest";
import { badLuck, buyable, recommend, type Item } from "./recommend";
import { houseMean, jarMean, type HousePool, type JarPool } from "./value";

// 기대값 = 승인된 목업(.claude/mockups/shop-v3.html)을 node로 돌린 결과(12-21 13시 값, 단위 억 → BP).
const E = 1e8;
const HB: HousePool = { kind: "houses", seedP: 0.6, pack: { mean: (0.9456 / 0.4) * E, q: [] }, dae: { mean: 2.364 * E, q: [] } };
const SUGAR: JarPool = { kind: "jars", jar: [[3, 0.5928], [6, 0.389], [24, 0.015], [72, 0.003], [400, 0.0002]], cake: { mean: 12.48 * E, q: Array(20).fill(12.48 * E) }, per: 12, swap: 0.4 * E };
const AT = "2026-12-21T13:00:00+09:00";
const mk = (id: number, fc: number, mean: number, until: string, o: Partial<Item> & { q?: number[] } = {}): Item => ({
  pid: id, name: String(id), fc, lim: null, per: null, until, img: null, mean: mean * E, est: false, low: false, at: AT, pool: null,
  parts: [{ q: o.q ? o.q.map((v) => v * E) : null, mean: mean * E, k: 1 }], ...o,
});
const END1 = "2026-12-23T08:00:00+09:00", END2 = "2026-12-30T23:59:00+09:00", END3 = "2026-12-31T00:00:00+09:00";
const P: Item[] = [
  mk(1, 990, 0.975, END1, { lim: 2, q: [.5,.5,.5,.5,.8,.8,.8,.8,1,1,1,1,1,1.2,1.2,1.2,1.2,1.5,1.5,1.5] }),
  mk(2, 7900, 8.63, END1, { lim: 2, q: [7,7,7,7,7,7,7,7,7,7,7,7,10,10,10,10,10,10,10,10] }),
  mk(3, 7900, 9.692, END1, { lim: 2, q: [4.85,5.36,5.99,6.31,6.52,6.76,7.3,7.77,8.08,8.41,8.75,9.21,9.9,10.5,11.2,12.3,13.8,14.8,16.2,17.8] }),
  mk(4, 14900, 18.31, END1, { lim: 2, q: [9.21,10.5,11.1,11.9,12.6,13.4,14.1,14.9,15.2,16.1,16.7,17.4,18.6,19.5,21.3,22.6,25.2,27,29.4,34.5] }),
  mk(5, 2000, jarMean(SUGAR, 1) / E, END3, { est: true, pool: { key: 1, pool: SUGAR, n: 1 } }),
  mk(6, 9900, jarMean(SUGAR, 5) / E, END3, { est: true, pool: { key: 1, pool: SUGAR, n: 5 } }),
  mk(7, 1900, houseMean(HB, 1) / E, END2, { pool: { key: 2, pool: HB, n: 1 } }),
  mk(8, 5500, houseMean(HB, 3) / E, END2, { pool: { key: 2, pool: HB, n: 3 } }),
  mk(9, 14900, 13.538, END2, { est: true, q: [6.06,6.1,6.13,6.16,6.2,6.25,6.31,6.44,6.88,7.57,11.11,12.71,14.15,15.28,16.82,18.7,21.06,24.56,28.21,35.48] }),
  mk(10, 990, 0.501, END2, { lim: 1, q: [.31,.32,.33,.33,.34,.34,.35,.36,.36,.38,.39,.42,.43,.45,.47,.51,.64,.77,.99,1.4] }),
  mk(11, 14900, 16.294, END2, { lim: 3, est: true, q: [7.28,7.96,8.57,8.84,9.46,9.86,10.44,10.94,11.46,12.4,12.86,13.49,14.25,16.22,17.53,19.18,20.53,24.08,30.57,41.86] }),
  mk(12, 9900, 7.8, END2, { est: true, q: [5.8,5.91,5.97,6.02,6.06,6.1,6.14,6.18,6.22,6.26,6.32,6.39,6.48,6.66,6.97,7.32,7.99,9.55,13.03,20.28] }),
  mk(13, 7900, 8.065, END2, { lim: 1, q: [4.1,4.62,5.09,5.41,5.73,6.06,6.37,6.65,6.93,7.24,7.57,7.95,8.34,8.78,9.27,9.86,10.54,11.44,12.74,15.79] }),
  mk(14, 3300, 2.669, END2, { est: true, q: [1.63,1.67,1.7,1.74,1.8,1.84,1.87,1.91,1.95,2.02,2.06,2.1,2.16,2.26,2.5,2.87,3.28,4.11,5.46,7.72] }),
  mk(15, 100, 0.00247, "2027-01-01T00:00:00+09:00", { lim: 50 }),
];
const ids = (r: ReturnType<typeof recommend>) => r.picks.map((p) => `${p.it.pid}x${p.k}`).join("+");

describe("묶음 평균(목업과 같음)", () => {
  it("흥부 하우스: 1채는 박씨 값 없음, 여러 채는 짝 맞추기", () => {
    expect(houseMean(HB, 1) / E).toBeCloseTo(0.9456, 6);
    expect(houseMean(HB, 2) / E).toBeCloseTo(2.74224, 6);
    expect(houseMean(HB, 3) / E).toBeCloseTo(4.368672, 6);
  });
  it("설탕 단지: 12개마다 공방, 남는 설탕 4,000만", () => {
    expect(jarMean(SUGAR, 1) / E).toBeCloseTo(1.162576, 5);
    expect(jarMean(SUGAR, 5) / E).toBeCloseTo(8.01467, 4);
  });
});

describe("recommend (12-21 13:10 값)", () => {
  const today = buyable(P, new Date("2026-12-21T13:10:00+09:00"));
  it.each([
    [500, "", 0, 0],
    [1000, "1x1", 0.975, 0.5],
    [4300, "1x1+14x1", 3.644, 2.45],
    [10000, "1x2+3x1", 11.642, 7.56],
    [30000, "4x2", 36.62, 25.2],
  ])("%i FC → %s", (fc, want, m, bad) => {
    const r = recommend(fc, today);
    expect(ids(r)).toBe(want);
    expect(r.mean / E).toBeCloseTo(m, 3);
    expect(r.used + r.left).toBe(fc);
    if (r.picks.length) expect(badLuck(r.picks) / E).toBeCloseTo(bad, 2);
  });
  it("묶음(흥부)은 합친 개수로: 5000 FC → 행운 + 흥부 2채", () => {
    const r = recommend(5000, today);
    expect(ids(r)).toBe("1x1+7x2");
    expect(r.mean / E).toBeCloseTo(3.7172, 3);
  });
  it("구매 제한을 넘지 않는다", () => {
    for (const fc of [5000, 30000, 100000]) for (const p of recommend(fc, today).picks) expect(p.k).toBeLessThanOrEqual(p.it.lim ?? Infinity);
  });
  it("1 FC당 1만 BP 미만(TP6530)은 추천하지 않는다", () => {
    expect(today.some((p) => p.pid === 15)).toBe(false);
  });
});

describe("판매 끝·오래된 값", () => {
  it("12-23 08:00 지나면 행운·윈터·134+·135+가 빠진다", () => {
    const after = buyable(P, new Date("2026-12-24T00:00:00+09:00"));
    expect(after.some((p) => [1, 2, 3, 4].includes(p.pid))).toBe(false);
    expect(ids(recommend(1000, after))).toBe("10x1");
    expect(ids(recommend(4300, after))).toBe("10x1+14x1");
    expect(ids(recommend(10000, after))).toBe("13x1+5x1");
    const r = recommend(30000, after);
    expect(ids(r)).toBe("6x3");
    expect(r.mean / E).toBeCloseTo(33.33, 1);
  });
  it("값이 8일 넘게 묵으면 그 상품은 아예 고르지 않는다", () => {
    expect(buyable(P, new Date("2026-12-29T14:00:00+09:00"))).toHaveLength(0);
  });
});
