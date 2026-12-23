import { describe, expect, it } from "vitest";
import { NOPAY_EXAMPLES, evPercent, nopayFromWon, nopaySummary } from "./model";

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
