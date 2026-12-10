import { describe, expect, it } from "vitest";
import type { PlayerLine, Side } from "../nexon/record";
import type { Played } from "../record/stats";
import { bestLineups, diffLineup, lineupKey, squadHistory, SUB } from "./history";

const pl = (spId: number, position: number, grade = 5): PlayerLine => ({ spId, position, grade, rating: 6, goal: 0, assist: 0, shoot: 0, effectiveShoot: 0, dribbleTry: 0, dribbleSuccess: 0 });
// 4-2-3-1 비슷한 선발 11명 + 교체 2명. over로 특정 자리만 바꾼다.
const POS = [0, 3, 4, 6, 7, 9, 11, 17, 18, 19, 25];
const squad = (over: Record<number, [number, number]> = {}) => [...POS.map((pos, i) => (over[i] ? pl(over[i][0], pos, over[i][1]) : pl(100 + i, pos))), pl(900, SUB), pl(901, SUB)];
const side = (players: PlayerLine[], result: Side["result"] = "승") => ({ ouid: "me", nickname: "me", result, endType: 0, players }) as unknown as Side;
const game = (date: string, players: PlayerLine[], result: Side["result"] = "승"): Played => ({ match: { id: date, date, type: 50, sides: [] }, me: side(players, result), opp: side([], "패") });

describe("lineupKey", () => {
  it("교체 선수와 자리 순서는 무시하고 카드·강화만 본다", () => {
    const moved = squad().map((p) => (p.spId === 108 ? { ...p, position: 21 } : p));
    expect(lineupKey(moved)).toBe(lineupKey(squad()));
    expect(lineupKey(squad({ 3: [103, 8] }))).not.toBe(lineupKey(squad()));
  });
  it("선발이 11명이 아니면(몰수패) null", () => {
    expect(lineupKey([])).toBeNull();
  });
});

describe("diffLineup", () => {
  it("들어온 카드, 빠진 카드, 강화 변화를 가른다", () => {
    expect(diffLineup(squad(), squad({ 1: [555, 3], 2: [102, 8] }))).toEqual([
      { kind: "in", spId: 555, grade: 3 },
      { kind: "grade", spId: 102, from: 5, grade: 8 },
      { kind: "out", spId: 101, grade: 5 },
    ]);
  });
});

describe("squadHistory", () => {
  const list = [
    // 일부러 날짜를 섞어 둔다
    game("2026-11-03T10:00:00", squad({ 1: [555, 3] }), "패"),
    game("2026-11-01T10:00:00", squad()),
    game("2026-11-02T10:00:00", squad(), "무"),
    game("2026-11-04T10:00:00", squad({ 1: [555, 3] })),
    game("2026-11-05T10:00:00", squad()),
    { ...game("2026-11-06T10:00:00", []), me: side([]) }, // 몰수패: 선수 기록 없음
  ];
  const h = squadHistory(list);

  it("카드가 바뀔 때마다 기간을 나누고 최근 기간이 먼저 온다", () => {
    expect(h.map((p) => [p.from.slice(0, 10), p.to.slice(0, 10), p.record.total])).toEqual([
      ["2026-11-05", "2026-11-05", 1],
      ["2026-11-03", "2026-11-04", 2],
      ["2026-11-01", "2026-11-02", 2],
    ]);
  });
  it("첫 기간은 변화 없음, 다음 기간은 앞 기간 대비 변화", () => {
    expect(h[2].changes).toEqual([]);
    expect(h[1].changes).toEqual([{ kind: "in", spId: 555, grade: 3 }, { kind: "out", spId: 101, grade: 5 }]);
    expect(h[1].record).toMatchObject({ win: 1, lose: 1 });
  });
  it("포메이션을 기간마다 센다", () => {
    expect(h[2].formations).toEqual([{ name: "4-2-3-1", count: 2 }]);
  });
  it("같은 조합은 기간이 떨어져 있어도 합쳐 순위를 낸다(3판 미만은 뺌)", () => {
    expect(bestLineups(h)).toEqual([expect.objectContaining({ games: 3, wins: 2, draws: 1, lose: 0, winRate: 67 })]);
  });
});
