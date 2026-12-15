import { describe, expect, it } from "vitest";
import { STAT_NAMES } from "../ovr";
import { adaptBonus, byWeight, compareHref, parseCompare, rowOf, statAt, totalBonus } from "./compare";

describe("강화·적응도·팀컬러 가산", () => {
  it("적응도는 단계당 +1, 1~5 밖은 잘라 낸다", () => {
    expect([1, 2, 5, 0, 9].map(adaptBonus)).toEqual([0, 1, 4, 0, 4]);
  });
  it("9강(+17) + 적응도 5(+4) + 팀컬러 +2 = +23", () => {
    expect(totalBonus({ lv: 9, adapt: 5, tc: 2 })).toBe(23);
    expect(statAt(100, { lv: 9, adapt: 5, tc: 2 })).toBe(123);
  });
  it("1강·적응도 1·팀컬러 0은 그대로", () => {
    expect(statAt(88, { lv: 1, adapt: 1, tc: 0 })).toBe(88);
  });
});

describe("rowOf", () => {
  it("가장 높은 값과 첫 카드 대비 차이", () => {
    expect(rowOf([100, 104, 97])).toEqual({ best: 104, diff: [null, 4, -3] });
  });
  it("값 없는 카드는 빼고, 한 장뿐이면 강조 없음", () => {
    expect(rowOf([null, 90, 95])).toEqual({ best: 95, diff: [null, null, null] });
    expect(rowOf([90, null])).toEqual({ best: null, diff: [null, null] });
    expect(rowOf([90, 90]).best).toBeNull();
  });
});

describe("byWeight", () => {
  it("LW는 드리블 16, 볼 컨트롤 14 순, 가중치 없는 능력치는 원래 순서로 뒤에", () => {
    const r = byWeight(STAT_NAMES, "LW");
    expect(r.slice(0, 2)).toEqual([{ stat: "드리블", weight: 16 }, { stat: "볼 컨트롤", weight: 14 }]);
    expect(r.filter((x) => x.weight > 0)).toHaveLength(12);
    expect(r[12]).toEqual({ stat: "슛 파워", weight: 0 });
    expect(r).toHaveLength(34);
  });
  it("가중치 표가 없는 SW·포지션 없음은 순서 그대로", () => {
    expect(byWeight(STAT_NAMES, "SW").map((x) => x.stat)).toEqual([...STAT_NAMES]);
    expect(byWeight(STAT_NAMES, null).map((x) => x.stat)).toEqual([...STAT_NAMES]);
  });
});

describe("parseCompare · compareHref", () => {
  it("카드별 값 읽기, 잘못된 값은 기본값", () => {
    expect(parseCompare({ ids: "101,202,303,404", g: "9,x,14", a: "5,0", p: "LW,ZZ", t: "2" })).toEqual([
      { spid: 101, lv: 9, adapt: 5, pos: "LW", tc: 2 },
      { spid: 202, lv: 1, adapt: 1, pos: null, tc: 0 },
      { spid: 303, lv: 1, adapt: 1, pos: null, tc: 0 },
    ]);
  });
  it("중복·음수 spid는 버린다", () => {
    expect(parseCompare({ ids: "5,5,-1,7" }).map((s) => s.spid)).toEqual([5, 7]);
    expect(parseCompare({})).toEqual([]);
  });
  it("왕복하면 같은 값, 기본값뿐인 항목은 생략", () => {
    const slots = parseCompare({ ids: "101,202", g: "9,1", p: "LW,", t: "0,3" });
    const href = compareHref(slots);
    expect(href).toBe("/player/compare?ids=101,202&g=9,1&p=LW,&t=0,3");
    expect(parseCompare(Object.fromEntries(new URLSearchParams(href.split("?")[1])))).toEqual(slots);
    expect(compareHref([])).toBe("/player/compare");
  });
});
