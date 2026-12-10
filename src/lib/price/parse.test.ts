import { describe, expect, it } from "vitest";
import { FormatError, parsePriceGraph } from "./parse";

// 실제 샘플 확인 전: 참고 저장소가 읽는 모양(alt 현재가, "value"/"time" 배열)을 흉내 낸 가짜 응답이다.
const html = (alt: string | null, value = '"1200", "1350.0"', time = '"12.08", "12.09"') =>
  `<div class="add_info">${alt === null ? "" : `<img alt="${alt}">`}</div><script>var d = { "value": [${value}], "time": [${time}] };</script>`;

describe("parsePriceGraph", () => {
  it("현재가와 일별 시세를 읽는다", () => {
    expect(parsePriceGraph(html("1,234,000"), 1, 5)).toEqual({ price: 1234000, history: [["12.08", 1200], ["12.09", 1350]] });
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
