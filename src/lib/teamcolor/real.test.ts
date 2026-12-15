import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { TeamColorDetail } from "../datacenter/team-color";
import { OVR_WEIGHTS, type OvrPosition, type Stats } from "../ovr";
import { breakdown, effectAt, minGradeFor, statBreakdown, realOvr, realStats, type Effect } from "./real";

// 해리 케인 데이터센터 응답에서 뽑은 공식 값(src/lib/datacenter/testdata).
const fx = JSON.parse(readFileSync(new URL("../datacenter/testdata/PlayerAbility-866202126-official.json", import.meta.url), "utf8")) as {
  base: { stats: Stats; positionOvr: Record<string, number> };
  teamColors: Record<string, TeamColorDetail>;
  official: Record<string, { stats: Stats; positionOvr: Record<string, number> }>;
};
const gold = { id: 10001, name: "금빛 물결", levels: [{ need: 5, ovr: 3, stats: {} }, { need: 8, ovr: 4, stats: {} }] };
const tc = (id: number, count: number) => effectAt(fx.teamColors[id], count)!;
const positions = Object.keys(OVR_WEIGHTS) as OvrPosition[];

describe("realStats·realOvr: 데이터센터 공식 값과 같다", () => {
  const cases: [string, { lv: number; adapt: number; effects: Effect[] }][] = [
    ["A", { lv: 9, adapt: 5, effects: [tc(1010, 8)] }], // 바이에른 3단계
    ["B", { lv: 8, adapt: 1, effects: [effectAt(gold, 8)!] }],
    ["C", { lv: 5, adapt: 1, effects: [tc(2006, 11), tc(40752, 8)] }], // 잉글랜드 4단계 + 관계
    ["D", { lv: 8, adapt: 1, effects: [tc(1010, 3), effectAt(gold, 8)!] }], // 소속과 강화 팀컬러를 함께 더한다
  ];
  it.each(cases)("%s", (k, s) => {
    expect(realStats(fx.base.stats, s)).toEqual(fx.official[k].stats);
    for (const p of positions) if (fx.official[k].positionOvr[p] !== undefined) expect(realOvr(fx.base.stats, p, s)).toBe(fx.official[k].positionOvr[p]);
  });
  it("세부 능력치 보너스는 가중치에 따라 OVR을 다르게 올린다(A: ST +25, CF +24)", () => {
    expect(fx.official.A.positionOvr.ST - fx.base.positionOvr.ST).toBe(25);
    expect(fx.official.A.positionOvr.CF - fx.base.positionOvr.CF).toBe(24);
  });
});

describe("effectAt", () => {
  it("인원에 맞는 가장 높은 단계, 첫 단계보다 적으면 null", () => {
    expect(effectAt(fx.teamColors[1010], 2)).toBeNull();
    expect(effectAt(fx.teamColors[1010], 7)).toMatchObject({ level: 2, ovr: 3, stats: {} });
    expect(effectAt(fx.teamColors[1010], 11)).toMatchObject({ level: 4, ovr: 4 });
  });
});

it("breakdown", () => {
  expect(breakdown(126, { lv: 9, adapt: 5, effects: [tc(1010, 8)] })).toBe("1강 126 + 강화 +17 + 적응도 +4 + 바이에른 뮌헨 3단계 +3(짧은 패스 +2·슛 파워 +1)");
});

it("minGradeFor: 적응도 5·9강(공식 ST 151)과 같아지려면 적응도 1 카드는 11강", () => {
  expect(minGradeFor(fx.base.stats, "ST", 151, (lv) => ({ lv, adapt: 1, effects: [tc(1010, 8)] }))).toEqual({ lv: 11, ovr: 151 });
  expect(minGradeFor(fx.base.stats, "ST", 999, (lv) => ({ lv, adapt: 1, effects: [] }))).toBeNull();
});

it("statBreakdown: 그 능력치에 붙는 보너스만", () => {
  const set = { lv: 9, adapt: 5, effects: [tc(1010, 8)] };
  expect(statBreakdown(120, "짧은 패스", set)).toBe("1강 120 + 강화 +17 + 적응도 +4 + 바이에른 뮌헨 3단계 +5(전체 +3·짧은 패스 +2)");
  expect(statBreakdown(120, "속력", set)).toBe("1강 120 + 강화 +17 + 적응도 +4 + 바이에른 뮌헨 3단계 +3");
});
