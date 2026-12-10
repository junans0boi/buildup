import { describe, expect, it } from "vitest";
import { STAT_NAMES } from "../ovr";
import { ovrByPosition } from "./ovr";

describe("ovrByPosition", () => {
  it("저장된 능력치로 17개 포지션 OVR을 낸다", () => {
    const all = Object.fromEntries(STAT_NAMES.map((n) => [n, 90]));
    const r = ovrByPosition(all);
    expect(Object.keys(r)).toHaveLength(17);
    expect(r.ST).toBe(90);
    expect(r.GK).toBe(90);
  });
  it("ST는 골 결정력 비중(18%)이 반영된다", () => {
    const s = Object.fromEntries(STAT_NAMES.map((n) => [n, 80]));
    s["골 결정력"] = 100; // 80 + 20×18/100 = 83.6 → 83
    expect(ovrByPosition(s).ST).toBe(83);
  });
  it("빠진 능력치가 있는 포지션은 빼고, 모르는 키는 throw", () => {
    expect(ovrByPosition({ 속력: 90 })).toEqual({});
    expect(() => ovrByPosition({ 스피드: 90 })).toThrow();
    expect(() => ovrByPosition({ 속력: "90" })).toThrow();
  });
});
