import { describe, expect, it } from "vitest";
import { itemsFrom, type ProductRow, type ValueRow } from "./load";
import { jarMean, type JarPool } from "./value";

const JAR: JarPool = { kind: "jars", jar: [[3, 0.6], [6, 0.4]], cake: { mean: 12e8, q: [] }, per: 12, swap: 4e7 };
const AT = "2026-12-22T00:12:00.000Z";
const prod = (pid: number, fc: number, parts: [string, number][]): ProductRow => ({ pid, name: `p${pid}`, fc, lim: null, per: null, until: null, img: null, parts: parts.map(([name, qty]) => ({ name, qty })) });
const titles: [number, string][] = [[1, "DR Top Price ALL (1~7강)"], [2, "[★] 상자"], [3, "눈꽃 설탕 단지"], [4, "옛 상자"]];
const values: ValueRow[] = [
  { sn: 1, at: AT, mean: 1e7, q: Array(20).fill(1e7), pool: null, est: false, low: false },
  { sn: 2, at: "2026-12-21T00:12:00.000Z", mean: 5e8, q: null, pool: null, est: true, low: false },
  { sn: 3, at: AT, mean: jarMean(JAR, 1), q: null, pool: JAR, est: true, low: false },
];

describe("itemsFrom", () => {
  const { items, na } = itemsFrom(
    [prod(10, 3300, [["상자", 1], ["DR Top Price ALL (1~7강)", 2], ["[블랙페스타] 쓸돌 코인", 7]]), prod(11, 9900, [["눈꽃 설탕 단지", 5]]), prod(12, 100, [["옛 상자", 1]])],
    titles,
    values,
  );
  it("구성품 × 개수, 코인은 뺌, 가장 오래된 시각, 추정 물려받음", () => {
    expect(items[0]).toMatchObject({ pid: 10, mean: 5e8 + 2e7, at: "2026-12-21T00:12:00.000Z", est: true, pool: null });
    expect(items[0].parts.map((p) => p.k)).toEqual([1, 2]);
  });
  it("설탕 단지 5개 묶음 = 5단지를 함께 센 평균", () => {
    expect(items[1].pool).toMatchObject({ key: 3, n: 5 });
    expect(items[1].mean).toBeCloseTo(jarMean(JAR, 5));
  });
  it("값 없는 구성품이 있으면 '값 없음'", () => {
    expect(na.map((n) => n.pid)).toEqual([12]);
  });
});
