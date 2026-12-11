import { describe, expect, it } from "vitest";
import { STAT_NAMES } from "../ovr";
import { enhanceBonus, gbClass, gradeClass, ovrByLevel, parseLv, positionOvrAt, posKind, STAT_GROUPS, statTone } from "./ability";

describe("STAT_GROUPS", () => {
  it("34종을 빠짐없이 한 번씩 담는다", () => {
    const all = STAT_GROUPS.flatMap((g) => g.stats);
    expect(all).toHaveLength(34);
    expect(new Set(all)).toEqual(new Set(STAT_NAMES));
  });
});

describe("statTone", () => {
  it("경계값", () => {
    expect(statTone(120).label).toBe("120 이상");
    expect(statTone(119).label).toBe("110~119");
    expect(statTone(100).label).toBe("100~109");
    expect(statTone(80).label).toBe("80~99");
    expect(statTone(79).label).toBe("80 미만");
  });
});

describe("강화별 OVR", () => {
  // 공식 공지 5106 누적 OVR: 2강 +1 … 13강 +27
  it("enhanceBonus는 공식 누적 표 그대로", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(enhanceBonus)).toEqual([0, 1, 2, 4, 6, 8, 11, 15, 17, 19, 21, 24, 27]);
  });
  it("ovrByLevel: 1강 126 → 13강 153", () => {
    const t = ovrByLevel(126);
    expect(t).toHaveLength(13);
    expect(t[0]).toEqual({ lv: 1, ovr: 126 });
    expect(t[4]).toEqual({ lv: 5, ovr: 132 });
    expect(t[12]).toEqual({ lv: 13, ovr: 153 });
    expect(ovrByLevel(undefined)).toEqual([]);
  });
  it("positionOvrAt: 강화만큼 더하고 높은 순, 모르는 키는 버림", () => {
    const base = { CB: 62, GK: 112, ST: 55, SW: 63, XX: 999 };
    expect(positionOvrAt(base, 1)).toEqual([
      { position: "GK", ovr: 112 }, { position: "SW", ovr: 63 }, { position: "CB", ovr: 62 }, { position: "ST", ovr: 55 },
    ]);
    expect(positionOvrAt(base, 8)[0]).toEqual({ position: "GK", ovr: 127 });
  });
  it("parseLv", () => {
    expect(parseLv("8")).toBe(8);
    expect(parseLv(["13"])).toBe(13);
    for (const bad of [undefined, "0", "14", "2.5", "x"]) expect(parseLv(bad)).toBe(1);
  });
  it("gradeClass·posKind", () => {
    expect([1, 2, 5, 8, 11].map(gradeClass)).toEqual(["", "bronze", "silver", "gold", "plat"]);
    expect([1, 4, 7, 10, 13].map(gbClass)).toEqual(["g0", "g1", "g2", "g3", "g4"]);
    expect([posKind("ST"), posKind("CAM"), posKind("SW"), posKind("GK")]).toEqual(["fw", "mf", "df", "gk"]);
  });
});
