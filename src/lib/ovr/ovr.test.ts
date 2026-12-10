import { describe, expect, it } from "vitest";
import { calcOvr, OVR_WEIGHTS, STAT_NAMES, type OvrPosition, type Stats } from "./index";

const positions = Object.keys(OVR_WEIGHTS) as OvrPosition[];

describe("OVR_WEIGHTS", () => {
  it.each(positions)("%s 가중치 합은 100이고 알려진 능력치만 쓴다", (p) => {
    const w = OVR_WEIGHTS[p];
    expect(Object.values(w).reduce((a, b) => a + b, 0)).toBe(100);
    for (const k of Object.keys(w)) expect(STAT_NAMES).toContain(k);
  });
  it("문서 표와 같은 개수(ST 13, CB 12, GK 6)", () => {
    expect(Object.keys(OVR_WEIGHTS.ST)).toHaveLength(13);
    expect(Object.keys(OVR_WEIGHTS.CB)).toHaveLength(12);
    expect(Object.keys(OVR_WEIGHTS.GK)).toHaveLength(6);
  });
});

describe("calcOvr", () => {
  const all = (v: number): Stats => Object.fromEntries(STAT_NAMES.map((n) => [n, v]));
  it("모든 능력치가 같으면 그 값", () => {
    for (const p of positions) expect(calcOvr(all(100), p)).toBe(100);
  });
  it("소수점은 버린다", () => {
    // ST: 골 결정력(18%)만 101 → 100.18 → 100
    expect(calcOvr({ ...all(100), "골 결정력": 101 }, "ST")).toBe(100);
    // 골 결정력 106 → 101.08 → 101
    expect(calcOvr({ ...all(100), "골 결정력": 106 }, "ST")).toBe(101);
  });
  it("LF·RF는 CF, RW는 LW와 같은 가중치", () => {
    const s: Stats = { ...all(90), 드리블: 120 };
    expect(calcOvr(s, "LF")).toBe(calcOvr(s, "CF"));
    expect(calcOvr(s, "RW")).toBe(calcOvr(s, "LW"));
  });
  it("필요한 능력치가 빠지면 null", () => {
    expect(calcOvr({ 속력: 100 }, "ST")).toBeNull();
  });
});
