import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRODUCTS } from "./data";
import { atLeastOnce, bySn, chanceAtLeast, expectedValue, floor, outcomes, perFc } from "./model";

describe("넥슨 확률 데이터", () => {
  it("상품마다 확률 합은 100%", () => {
    for (const p of PRODUCTS) expect(p.rows.reduce((s, r) => s + r.count * r.percent, 0)).toBeCloseTo(100, 4);
  });
  it("docs/data CSV와 값이 같다", () => {
    const lines = readFileSync("docs/data/shop_probability.csv", "utf8").split("\n").filter((l) => l && !l.startsWith("#")).slice(1);
    const rows = lines.map((l) => (l.match(/("[^"]*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "")));
    expect(rows.length).toBe(PRODUCTS.reduce((s, p) => s + p.rows.length, 0));
    const seen: Record<string, number> = {};
    for (const [sn, item, count, percent, bp, ref] of rows) {
      const i = (seen[sn] = (seen[sn] ?? -1) + 1);
      const r = bySn(+sn)!.rows[i];
      expect(r).toEqual({ item, count: +count, percent: +percent, ...(bp && { bp: +bp }), ...(ref && { ref: +ref }) });
    }
  });
  it("ref는 모두 있는 상품을 가리킨다", () => {
    for (const p of PRODUCTS) for (const r of p.rows) if (r.ref) expect(bySn(r.ref)).toBeDefined();
  });
});

describe("기댓값", () => {
  it("행운의 BP 카드(1억~2억) = 2억x27% + 1.4억x55% + 1억x18% = 1.49억", () => {
    const o = outcomes(bySn(25898)!, {});
    expect(expectedValue(o)).toBeCloseTo(149_000_000);
    expect(o.every((x) => x.known)).toBe(true);
    expect(floor(o)).toEqual({ min: 100_000_000, p: 0.18 });
    expect(chanceAtLeast(o, expectedValue(o))).toBeCloseTo(0.27);
  });
  it("반반 상자: 안에 든 상품 기댓값을 끌어오고, 모르는 선수팩은 0으로 두고 known=false", () => {
    const box = bySn(25913)!;
    const o = outcomes(box, {});
    expect(o[1]).toEqual({ p: 0.5, v: 1_000_000_000, known: true });
    expect(o[0].known).toBe(false);
    expect(expectedValue(o)).toBeCloseTo(500_000_000);
  });
  it("선수팩 줄 가치를 넣으면 상자까지 전파된다", () => {
    const pack = bySn(25894)!;
    const values = Object.fromEntries(pack.rows.map((_, i) => [`25894:${i}`, 1_000_000_000]));
    expect(expectedValue(outcomes(pack, values))).toBeCloseTo(1_000_000_000);
    expect(expectedValue(outcomes(bySn(25913)!, values))).toBeCloseTo(1_000_000_000);
  });
  it("사용자 입력이 정해진 BP보다 우선", () => {
    expect(expectedValue(outcomes(bySn(25903)!, { "25903:0": 5 }))).toBe(5);
  });
});

describe("효율과 반복 확률", () => {
  it("FC당 효율 = 기댓값 / 가격, 가격 0이면 null", () => {
    expect(perFc(149_000_000, 1000)).toBe(149_000);
    expect(perFc(1, 0)).toBeNull();
  });
  it("n번 열어 한 번 이상", () => {
    expect(atLeastOnce(0.5, 1)).toBe(0.5);
    expect(atLeastOnce(0.5, 2)).toBe(0.75);
    expect(atLeastOnce(0.1, 0)).toBe(0);
    expect(atLeastOnce(1, 3)).toBe(1);
  });
});
