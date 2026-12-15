import { describe, expect, it } from "vitest";
import { STAT_NAMES } from "../ovr";
import type { ColorRow } from "../teamcolor/real";
import type { StatName } from "../ovr";
import { adaptBonus, byWeight, compareHref, detailHref, NONE, noColors, parseCompare, parseTab, rowOf, settingOf, slotStat, type SlotColors } from "./compare";

describe("강화·적응도·팀컬러 가산", () => {
  const rows = new Map<number, ColorRow>([
    [1010, { id: 1010, name: "바이에른 뮌헨", category: "affiliation", type: "club", minGrade: null, levels: [{ need: 3, ovr: 1, stats: {} }, { need: 6, ovr: 3, stats: {} }, { need: 8, ovr: 3, stats: { "짧은 패스": 2 } }] }],
    [10001, { id: 10001, name: "금빛 물결", category: "enhance", type: "grade", minGrade: 8, levels: [{ need: 5, ovr: 3, stats: {} }, { need: 8, ovr: 4, stats: {} }] }],
  ]);
  const tc = { aff: [1010, 3], feat: NONE, enh: [10001, 2] } as SlotColors;
  it("적응도는 단계당 +1, 1~5 밖은 잘라 낸다", () => {
    expect([1, 2, 5, 0, 9].map(adaptBonus)).toEqual([0, 1, 4, 0, 4]);
  });
  it("9강 + 적응도 5 + 바이에른 3단계(+3, 짧은 패스 +2) + 금빛 2단계(+4)", () => {
    const set = settingOf({ lv: 9, adapt: 5, tc }, rows);
    expect(set.effects.map((e) => [e.id, e.level])).toEqual([[1010, 3], [10001, 2]]);
    const stats = Object.fromEntries(STAT_NAMES.map((n) => [n, 100])) as Record<StatName, number>;
    expect(slotStat(stats, "짧은 패스", set)).toBe(100 + 17 + 4 + 3 + 4 + 2);
    expect(slotStat(stats, "속력", set)).toBe(128);
  });
  it("강화 팀컬러는 카드 강화가 조건보다 낮으면 빠진다", () => {
    expect(settingOf({ lv: 7, adapt: 1, tc }, rows).effects.map((e) => e.id)).toEqual([1010]);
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
    const none = { aff: NONE, feat: NONE, enh: NONE };
    expect(parseCompare({ ids: "101,202,303,404", g: "9,x,14", a: "5,0", p: "LW,ZZ", t: "1010.3_0.0_10001.2,2,1.9_x_" })).toEqual([
      { spid: 101, lv: 9, adapt: 5, pos: "LW", tc: { aff: [1010, 3], feat: NONE, enh: [10001, 2] } },
      { spid: 202, lv: 1, adapt: 1, pos: null, tc: none }, // 옛 주소의 전체 +N
      { spid: 303, lv: 1, adapt: 1, pos: null, tc: none }, // 단계가 범위 밖
    ]);
  });
  it("중복·음수 spid는 버린다", () => {
    expect(parseCompare({ ids: "5,5,-1,7" }).map((s) => s.spid)).toEqual([5, 7]);
    expect(parseCompare({})).toEqual([]);
  });
  it("왕복하면 같은 값, 기본값뿐인 항목은 생략", () => {
    const slots = parseCompare({ ids: "101,202", g: "9,1", p: "LW,", t: "0.0_0.0_0.0,1010.2_0.0_0.0" });
    const href = compareHref(slots);
    expect(href).toBe("/player/compare?ids=101,202&g=9,1&p=LW,&t=0.0_0.0_0.0,1010.2_0.0_0.0");
    expect(parseCompare(Object.fromEntries(new URLSearchParams(href.split("?")[1])))).toEqual(slots);
    expect(compareHref([])).toBe("/player/compare");
  });
});

describe("상세 탭", () => {
  it("모르는 값은 능력치 탭, 기본 탭은 주소에 넣지 않는다", () => {
    expect(parseTab("pay")).toBe("pay");
    expect(parseTab(["enh"])).toBe("enh");
    expect(parseTab("x")).toBe("ability");
    expect(parseTab(undefined)).toBe("ability");
    expect(detailHref(1, 1, 1, noColors(), "ability")).toBe("/player/1");
    expect(detailHref(1, 9, 5, noColors(), "pos")).toBe("/player/1?tab=pos&lv=9&a=5");
  });
});
