import { describe, expect, it } from "vitest";
import { seededRng } from "../enhance/model";
import { NOPAY_EXAMPLES, nopayFromWon, PRACTICE_PRODUCT, drawRow, evPercent, grownOvr, nopaySummary } from "./model";

describe("상점 연습실", () => {
  const rows = PRACTICE_PRODUCT.rows;

  it("넥슨 공개 확률(행운의 BP 카드 27/55/18%)을 쓰고 합은 100%다", () => {
    expect(rows.map((r) => [r.bp, r.percent])).toEqual([[200_000_000, 27], [140_000_000, 55], [100_000_000, 18]]);
    expect(rows.reduce((a, r) => a + r.count * r.percent, 0)).toBeCloseTo(100);
  });

  it("난수 경계에서 줄이 갈린다", () => {
    expect(drawRow(rows, () => 0)).toBe(0);
    expect(drawRow(rows, () => 0.2699)).toBe(0);
    expect(drawRow(rows, () => 0.27)).toBe(1);
    expect(drawRow(rows, () => 0.8199)).toBe(1);
    expect(drawRow(rows, () => 0.82)).toBe(2);
    expect(drawRow(rows, () => 0.9999)).toBe(2);
  });

  it("시드를 고정하면 결과가 같고, 많이 뽑으면 공개 확률에 가깝다", () => {
    const draw = (seed: number, n: number) => {
      const rng = seededRng(seed);
      return Array.from({ length: n }, () => drawRow(rows, rng));
    };
    expect(draw(42, 20)).toEqual(draw(42, 20));
    const many = draw(7, 100_000);
    rows.forEach((r, i) => expect(many.filter((x) => x === i).length / many.length).toBeCloseTo(r.percent / 100, 2));
  });
});

describe("선수 키우기", () => {
  it("5주 동안 고른 훈련만큼 OVR이 오른다", () => {
    expect(grownOvr([])).toBe(52);
    expect(grownOvr([3, 2, 1])).toBe(58);
    expect(grownOvr([3, 3, 3, 3, 3, 3, 3])).toBe(67);
  });
});

describe("현질 안 했다면", () => {
  it("예시 합계와 기댓값 대비 비율", () => {
    expect(nopaySummary(NOPAY_EXAMPLES)).toEqual({ fc: 34650, got: 30, ev: 43, percent: 70 });
    expect(NOPAY_EXAMPLES.map((x) => evPercent(x.got, x.ev))).toEqual([58, 150, 56]);
    expect(evPercent(5, 0)).toBe(0);
  });
});

describe("현질 금액 환산", () => {
  it("원 → 캐시·FC·치킨, 음수와 소수는 버린다", () => {
    expect(nopayFromWon(99_000)).toEqual({ cash: 99_000, fc: 9_900, chicken: 4 });
    expect(nopayFromWon(-5)).toEqual({ cash: 0, fc: 0, chicken: 0 });
    expect(nopayFromWon(19.9)).toEqual({ cash: 19, fc: 1, chicken: 0 });
  });
});
