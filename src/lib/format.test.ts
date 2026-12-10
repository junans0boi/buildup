import { describe, expect, it } from "vitest";
import { bigNum, bp, josa, parseAmount } from "./format";

describe("bigNum", () => {
  it("만 아래는 그대로, 만·억·조로 줄인다", () => {
    expect(bigNum(0)).toBe("0");
    expect(bigNum(2052)).toBe("2,052");
    expect(bigNum(74_500_000)).toBe("7,450만");
    expect(bigNum(149_000_000)).toBe("1.49억");
    expect(bigNum(100_000_000)).toBe("1억");
    expect(bigNum(1_472_800_000)).toBe("14.7억");
    expect(bigNum(14_537_000_000)).toBe("145억");
    expect(bigNum(3_594_353_000_000_000)).toBe("3,594조 3,530억");
    expect(bigNum(2_000_000_000_000)).toBe("2조");
    expect(bigNum(-149_000_000)).toBe("-1.49억");
    expect(bp(60_000_000)).toBe("6,000만 BP");
  });
  it("반올림이 단위를 넘기면 다음 단위로", () => {
    expect(bigNum(9_999.6)).toBe("1만");
    expect(bigNum(99_999_999)).toBe("1억");
    expect(bigNum(999_999_999_999)).toBe("1조");
    expect(bigNum(1_999_999_999_999)).toBe("2조");
  });
});

describe("parseAmount", () => {
  it("억·만·조와 숫자를 읽는다", () => {
    expect(parseAmount("3420")).toBe(3420);
    expect(parseAmount("1억 4,240만")).toBe(142_400_000);
    expect(parseAmount("1.5억")).toBe(150_000_000);
    expect(parseAmount("2조 30억")).toBe(2_003_000_000_000);
    expect(parseAmount("5000만 BP")).toBe(50_000_000);
    expect(parseAmount("1억 500")).toBe(100_000_500);
  });
  it("못 읽으면 null", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("만억")).toBeNull();
  });
});

describe("josa", () => {
  it("BP 뒤에는 받침 없는 조사", () => {
    expect(josa("2,052 BP", "을/를")).toBe("2,052 BP를");
    expect(josa("1억 BP", "이에요/예요")).toBe("1억 BP예요");
    expect(josa("1억", "이에요/예요")).toBe("1억이에요");
  });
  it("한글 받침과 ㄹ 받침의 으로/로", () => {
    expect(josa("휴식", "으로/로")).toBe("휴식으로");
    expect(josa("드리블", "으로/로")).toBe("드리블로");
    expect(josa("패스", "으로/로")).toBe("패스로");
    expect(josa("선수", "은/는")).toBe("선수는");
    expect(josa("카드", "이/가")).toBe("카드가");
  });
  it("숫자는 읽는 소리로", () => {
    expect(josa("58", "이에요/예요")).toBe("58이에요");
    expect(josa("59", "이에요/예요")).toBe("59예요");
    expect(josa("61", "으로/로")).toBe("61로");
    expect(josa("10", "을/를")).toBe("10을");
    expect(josa("1,000", "이/가")).toBe("1,000이");
    expect(josa("2조", "은/는")).toBe("2조는");
    expect(josa("3", "은/는")).toBe("3은");
    expect(josa("60%", "을/를")).toBe("60%를");
    expect(josa("OVR", "이/가")).toBe("OVR이");
  });
});
