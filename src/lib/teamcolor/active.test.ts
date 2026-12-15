import { describe, expect, it } from "vitest";
import type { TeamColor } from "../datacenter/parse";
import { afterSwap, choose, effectsFor, judge, type Member } from "./active";
import { minGradeFor, type ColorRow } from "./real";

const club: ColorRow = { id: 1023, name: "롬바르디아 FC", category: "affiliation", type: "club", minGrade: null, levels: [{ need: 3, ovr: 1, stats: {} }, { need: 6, ovr: 3, stats: {} }, { need: 8, ovr: 3, stats: { "골 결정력": 2 } }, { need: 11, ovr: 4, stats: {} }] };
const nation: ColorRow = { ...club, id: 2010, name: "포르투갈", type: "nation" };
const duo: ColorRow = { id: 40001, name: "콤비", category: "feature", type: "relation", minGrade: null, levels: [{ need: 2, ovr: 0, stats: { 드리블: 2 } }] };
const gold: ColorRow = { id: 10001, name: "금빛 물결", category: "enhance", type: "grade", minGrade: 8, levels: [{ need: 5, ovr: 3, stats: {} }, { need: 8, ovr: 4, stats: {} }] };
const rows = new Map([club, nation, duo, gold].map((r) => [r.id, r]));
const t = (id: number, kind: TeamColor["kind"] = "belong"): TeamColor => ({ id, name: String(id), kind });
const m = (spid: number, grade: number, ids: number[] | null): Member => ({ spid, grade, teamColors: ids && ids.map((id) => t(id, id === 40001 ? "relation" : "belong")) });

// 롬바르디아 6명(2단계), 포르투갈 3명, 단일팀 11명, 콤비 2명, 8강 이상 5명
const xi: Member[] = [
  ...[1, 2, 3, 4, 5, 6].map((i) => m(i, i <= 5 ? 9 : 5, [1023, 90000000, ...(i <= 2 ? [40001] : [])])),
  ...[7, 8, 9].map((i) => m(i, 3, [2010, 90000000])),
  m(10, 3, [90000000]),
  m(11, 3, null),
];

describe("judge·choose", () => {
  const j = judge(xi, rows);
  it("단일팀은 빼고 단계 높은 소속부터, 3명 미만은 없음", () => {
    expect(j.affiliation.map((a) => [a.id, a.count, a.effect.level, a.next])).toEqual([[1023, 6, 2, 8], [2010, 3, 1, 6]]);
    expect(j.unknown).toBe(1);
  });
  it("특성은 켤 수 있는 것만, 기본은 꺼짐", () => {
    expect(j.feature.map((a) => a.id)).toEqual([40001]);
    expect(choose(j).feature).toBeNull();
    expect(choose(j, { feature: 40001 }).feature?.id).toBe(40001);
  });
  it("강화 팀컬러는 조건 강화 이상 인원으로", () => expect(j.enhance).toMatchObject({ id: 10001, count: 5, effect: { level: 1, ovr: 3 } }));
  it("사용자가 고른 소속, 0이면 끔, 켜질 수 없는 id면 기본", () => {
    expect(choose(j, { affiliation: 2010 }).affiliation?.id).toBe(2010);
    expect(choose(j, { affiliation: 0 }).affiliation).toBeNull();
    expect(choose(j, { affiliation: 999 }).affiliation?.id).toBe(1023);
  });
});

describe("effectsFor·afterSwap·minGradeFor", () => {
  const c = choose(judge(xi, rows), { feature: 40001 });
  it("가진 팀컬러와 조건을 넘는 강화 팀컬러만 붙는다", () => {
    expect(effectsFor(xi[0], 9, c).map((e) => e.id)).toEqual([1023, 40001, 10001]);
    expect(effectsFor(xi[6], 3, c)).toEqual([]);
  });
  it("교체 뒤 인원·단계", () => {
    const a = c.affiliation!;
    expect(afterSwap(a, club, xi[0], m(0, 1, [1023]))).toEqual({ count: 6, level: 2 });
    expect(afterSwap(a, club, xi[0], m(0, 1, [2010]))).toEqual({ count: 5, level: 1 });
    expect(afterSwap(a, club, xi[6], m(0, 1, [1023]))).toEqual({ count: 7, level: 2 });
  });
  it("목표 OVR 이상이 되는 최소 강화", () => {
    const base = { 속력: 100 } as const;
    // ST 가중치에 없는 능력치 하나뿐이면 계산할 수 없다
    expect(minGradeFor(base, "ST", 110, (lv) => ({ lv, adapt: 1, effects: [] }))).toBeNull();
  });
});
