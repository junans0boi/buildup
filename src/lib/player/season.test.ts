import { describe, expect, it } from "vitest";
import { byRelease, classAbbr, classKind, classYear, groupClasses } from "./season";

const C = (id: number, name: string) => ({ id, name });
const LIVE26 = C(300, "26 LIVE (26 LIVE)");
const LIVE25 = C(325, "25 LIVE (25 LIVE)");
const PL26 = C(519, "26 PL (26 Premium Live)");
const KL19 = C(503, "19 PLS (19 Premium Live Spring)");
const BTB = C(256, "BTB (Back to Back)");
const EVO = C(886, "EVO-CU (EVO-Champions of Europe)");
const ICON = C(101, "ICON (ICON)");
const ICONTM = C(100, "ICON TM (ICON The Moment)");

describe("classYear·classKind", () => {
  it("이름 앞 두 자리 연도", () => {
    expect(classYear("26KLeague (26KLeague)")).toBe(26);
    expect(classYear("19 PLS")).toBe(19);
    expect(classYear("2012 KH (2012 KH)")).toBeNull();
    expect(classYear("BTB")).toBeNull();
    expect(classYear(null)).toBeNull();
  });
  it("종류", () => {
    expect([LIVE26, PL26, KL19, BTB, EVO, ICON].map(classKind)).toEqual(["live", "live", "live", "special", "special", "icon"]);
  });
});

describe("byRelease", () => {
  it("스페셜 최신 → 라이브 연도순 → 아이콘", () => {
    expect([ICONTM, LIVE25, BTB, KL19, ICON, LIVE26, EVO, PL26].sort(byRelease)).toEqual([EVO, BTB, PL26, LIVE26, LIVE25, KL19, ICON, ICONTM]);
  });
});

describe("groupClasses", () => {
  it("묶음 순서와 빈 묶음 제외", () => {
    const g = groupClasses([LIVE25, BTB, LIVE26]);
    expect(g.map((x) => x.label)).toEqual(["스페셜 시즌", "라이브·K리그"]);
    expect(g[1].items).toEqual([LIVE26, LIVE25]);
  });
  it("원본 배열을 바꾸지 않는다", () => {
    const a = [LIVE25, LIVE26];
    groupClasses(a);
    expect(a).toEqual([LIVE25, LIVE26]);
  });
});

describe("classAbbr", () => {
  it("괄호 풀이름을 뗀다", () => {
    expect(classAbbr("24 UCL (24 UEFA Champions League)")).toBe("24 UCL");
    expect(classAbbr("ICON TM(제한) (ICON The Moment Bound)")).toBe("ICON TM(제한)");
    expect(classAbbr("BTB")).toBe("BTB");
    expect(classAbbr(null)).toBe("?");
  });
});
