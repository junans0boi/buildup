import { describe, expect, it } from "vitest";
import { allow, hasLeft, ipOf, LIMITS, spend } from "./ratelimit";

describe("IP별 요청 제한", () => {
  it("1분 상한을 넘으면 막고, 1분 뒤 풀린다", () => {
    const t = 1_000_000;
    for (let i = 0; i < LIMITS.nexon.minute; i++) expect(allow("1.1.1.1", "nexon", t)).toBe(true);
    expect(allow("1.1.1.1", "nexon", t)).toBe(false);
    expect(allow("2.2.2.2", "nexon", t)).toBe(true); // 다른 사람은 따로
    expect(allow("1.1.1.1", "nexon", t + 60_001)).toBe(true);
  });
  it("하루 상한은 1분이 지나도 남는다", () => {
    let t = 5_000_000;
    for (let i = 0; i < LIMITS.nexon.day; i++, t += 7_000) expect(allow("3.3.3.3", "nexon", t)).toBe(true);
    expect(allow("3.3.3.3", "nexon", t + 120_000)).toBe(false);
  });
  it("새로 받은 개수는 나중에 더하고, 다 쓰면 hasLeft가 false", () => {
    const t = 9_000_000;
    expect(hasLeft("4.4.4.4", "priceFetch", t)).toBe(true);
    spend("4.4.4.4", "priceFetch", LIMITS.priceFetch.day - 1, t);
    expect(hasLeft("4.4.4.4", "priceFetch", t)).toBe(true);
    spend("4.4.4.4", "priceFetch", 1, t);
    expect(hasLeft("4.4.4.4", "priceFetch", t)).toBe(false);
    expect(hasLeft("4.4.4.4", "priceFetch", t + 86_400_001)).toBe(true);
  });
  it("Caddy가 붙인 마지막 IP를 쓴다", () => {
    expect(ipOf("9.9.9.9, 5.5.5.5")).toBe("5.5.5.5");
    expect(ipOf(null)).toBe("local");
  });
});
