import { describe, expect, it } from "vitest";
import { seededRng } from "../enhance/model";
import { NOPAY_EXAMPLES, PRACTICE_GRADES, drawGrade, evPercent, grownOvr, nopaySummary } from "./model";

describe("상점 연습실", () => {
  it("연습용 확률의 합은 1이다", () => {
    expect(PRACTICE_GRADES.reduce((a, g) => a + g.p, 0)).toBeCloseTo(1);
  });

  it("난수 경계에서 등급이 갈린다", () => {
    expect(drawGrade(() => 0)).toBe("최고");
    expect(drawGrade(() => 0.0499)).toBe("최고");
    expect(drawGrade(() => 0.05)).toBe("희귀");
    expect(drawGrade(() => 0.2999)).toBe("희귀");
    expect(drawGrade(() => 0.3)).toBe("일반");
    expect(drawGrade(() => 0.9999)).toBe("일반");
  });

  it("시드를 고정하면 결과가 같고, 많이 뽑으면 정한 비율에 가깝다", () => {
    const draw = (seed: number, n: number) => {
      const rng = seededRng(seed);
      return Array.from({ length: n }, () => drawGrade(rng));
    };
    expect(draw(42, 20)).toEqual(draw(42, 20));
    const many = draw(7, 100_000);
    for (const g of PRACTICE_GRADES) {
      expect(many.filter((x) => x === g.name).length / many.length).toBeCloseTo(g.p, 2);
    }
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
