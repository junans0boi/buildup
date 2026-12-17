import { describe, expect, it } from "vitest";
import { continentOf } from "./continent";

describe("continentOf", () => {
  it("국적 이름으로 공식 대륙 필터 값을 준다", () => {
    expect(continentOf("잉글랜드")).toBe(2);
    expect(continentOf("코트디부아르")).toBe(3);
    expect(continentOf("브라질")).toBe(4);
    expect(continentOf("대한민국")).toBe(5);
    expect(continentOf("뉴질랜드")).toBe(6);
    expect(continentOf("멕시코")).toBe(7);
  });
  it("공백·여러 낱말 이름도 맞추고, 모르는 이름·빈 값은 null", () => {
    expect(continentOf(" 남아프리카공화국 ")).toBe(3);
    expect(continentOf("보스니아헤르체고비나")).toBe(2);
    expect(continentOf("아틀란티스")).toBeNull();
    expect(continentOf(null)).toBeNull();
  });
});
