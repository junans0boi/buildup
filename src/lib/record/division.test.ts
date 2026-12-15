import { describe, expect, it } from "vitest";
import { DIVISIONS, divisionIcon, divisionName } from "./division";

describe("divisionIcon", () => {
  it("넥슨 랭킹 규칙대로 번호를 매긴다", () => {
    expect(divisionIcon(800, 50)).toMatch(/ico_rank0\.png$/);
    expect(divisionIcon(1800, 52)).toMatch(/ico_rank7_m\.png$/); // 마스터2 감독모드
    expect(divisionIcon(2500, 50)).toMatch(/ico_rank14\.png$/); // 프로3
    expect(divisionIcon(3100, 50)).toMatch(/ico_rank20\.png$/);
    expect(divisionIcon(1500, 50)).toBeNull();
  });
  it("division.json 21개를 모두 덮는다", () => {
    expect(DIVISIONS).toHaveLength(21);
    expect(divisionName(2600)).toBe("세미프로1");
    expect(divisionName(1)).toBe("등급 1");
  });
});
