import { describe, expect, it } from "vitest";
import { inferTeamColors } from "./infer-team-colors";
import type { TeamColor } from "./parse";

const club: TeamColor = { id: 1, name: "토트넘", kind: "belong" };
const nation: TeamColor = { id: 2, name: "잉글랜드", kind: "belong" };
const euro: TeamColor = { id: 9, name: "UEFA EURO 2024", kind: "belong" };
const rel: TeamColor = { id: 5, name: "동료", kind: "relation" };
const spid = (cls: number, pid: number) => cls * 1_000_000 + pid;

describe("inferTeamColors", () => {
  // 815 시즌 카드 3장에 EURO 2024가 붙고, 300 시즌에는 없다.
  const seasonCards = [11, 12, 13].flatMap((pid) => [
    { spid: spid(815, pid), teamColors: [club, euro] },
    { spid: spid(300, pid), teamColors: [club] },
  ]);

  it("실제 카드 2장 이상이면 공통 항목에 대상 시즌 항목을 더해 채우고 inferred를 붙인다", () => {
    const cards = [...seasonCards, { spid: spid(300, 1), teamColors: [club, nation, rel] }, { spid: spid(400, 1), teamColors: [club, nation, rel] }, { spid: spid(815, 1), teamColors: null }];
    const { fills, needPids } = inferTeamColors(cards);
    expect(new Set(fills.get(spid(815, 1))!.map((t) => t.id))).toEqual(new Set([1, 2, 5, 9]));
    expect(fills.get(spid(815, 1))!.every((t) => t.inferred)).toBe(true);
    expect(needPids.size).toBe(0);
  });

  it("실제 카드 1장이면 그 카드의 시즌 항목을 빼고 대상 시즌 항목을 더한다", () => {
    const cards = [...seasonCards, { spid: spid(815, 2), teamColors: [club, nation, euro] }, { spid: spid(300, 2), teamColors: null }];
    expect(inferTeamColors(cards).fills.get(spid(300, 2))!.map((t) => t.id).sort()).toEqual([1, 2]);
  });

  it("실제 카드가 없는 선수는 채우지 않고 요청 대상으로 돌린다", () => {
    const { fills, needPids } = inferTeamColors([{ spid: spid(300, 3), teamColors: null }, { spid: spid(815, 3), teamColors: null }]);
    expect(fills.size).toBe(0);
    expect([...needPids]).toEqual([3]);
  });
});
