import { describe, expect, it } from "vitest";
import { KANE_216_3, RONALDO_ICONTM_BOUND_9, TAREMI_230_9 } from "./fixtures";
import { FormatError, parsePriceGraph } from "./parse";

// 오류 경우를 만들기 쉬운 작은 가짜 응답. 실제 응답은 fixtures.ts.
const html = (alt: string | null, value = '"1200", "1350.0"', time = '"12.08", "12.09"') =>
  `<div class="add_info">${alt === null ? "" : `<img alt="${alt}">`}</div><script>var d = { "value": [${value}], "time": [${time}] };</script>`;

describe("parsePriceGraph", () => {
  it("현재가와 일별 시세를 읽는다", () => {
    expect(parsePriceGraph(html("1,234,000"), 1, 5)).toEqual({ price: 1234000, history: [["12.08", 1200], ["12.09", 1350]], flatDays: 1 });
  });
  it("현재가가 없거나 0이면 null(지어내지 않는다)", () => {
    expect(parsePriceGraph(html(null), 1, 1).price).toBeNull();
    expect(parsePriceGraph(html("0"), 1, 1).price).toBeNull();
  });
  it("일별 배열이 없으면 FormatError", () => {
    expect(() => parsePriceGraph("<html><body>점검 중</body></html>", 1, 1)).toThrow(FormatError);
    expect(() => parsePriceGraph('<img alt="1,000">', 1, 1)).toThrow(/value/);
  });
  it("배열 길이가 다르거나 숫자가 아니면 FormatError", () => {
    expect(() => parsePriceGraph(html("1", '"1", "2"', '"12.08"'), 1, 1)).toThrow(FormatError);
    expect(() => parsePriceGraph(html("1", '"abc"', '"12.08"'), 1, 1)).toThrow(FormatError);
  });
});

describe("parsePriceGraph 실제 응답(2026-12-15)", () => {
  it("현재가는 alt 값(BP), 일별 365일, 마지막이 어제", () => {
    const r = parsePriceGraph(RONALDO_ICONTM_BOUND_9, 110037576, 9);
    expect(r.price).toBe(72400);
    expect(r.history).toHaveLength(365);
    expect(r.history.at(-1)).toEqual(["12.14", 64800]);
    expect(r.flatDays).toBe(1);
  });
  it("거래가 없는 카드는 마지막 값이 계속 이어진다", () => {
    expect(parsePriceGraph(KANE_216_3, 216202126, 3)).toMatchObject({ price: 1000, flatDays: 44 });
    expect(parsePriceGraph(TAREMI_230_9, 230241788, 9)).toMatchObject({ price: 20900, flatDays: 109 });
  });
});
