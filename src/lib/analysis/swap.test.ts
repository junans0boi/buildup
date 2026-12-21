import { describe, expect, it } from "vitest";
import type { PlayerLine, Side } from "../nexon/record";
import type { RankerStats } from "../nexon/ranker";
import type { Played } from "../record/stats";
import { rankerKey } from "./diagnose";
import { SUB } from "./history";
import { MIN_SWAP_GAMES, positionSwaps, rowOf, verdictOf } from "./swap";

const RW = 23;
const LB = 7;
const POS = [0, 3, 4, LB, 2, 9, 11, 17, 18, 19, RW];
const pl = (spId: number, position: number, grade = 5, over: Partial<PlayerLine> = {}): PlayerLine => ({ spId, position, grade, rating: 7, goal: 0, assist: 0, shoot: 0, effectiveShoot: 0, dribbleTry: 0, dribbleSuccess: 0, ...over });
/** 선발 11명. over[자리] = 그 자리 선수 */
const squad = (over: Record<number, PlayerLine> = {}) => [...POS.map((pos, i) => over[pos] ?? pl(100 + i, pos)), pl(900, SUB)];
let n = 0;
const game = (players: PlayerLine[], result: Side["result"] = "승", goals = [2, 1]): Played => {
  const d = new Date(Date.UTC(2026, 11, 1) + n++ * 3600_000).toISOString().slice(0, 19);
  const side = (ps: PlayerLine[], r: Side["result"], g: number) => ({ ouid: "x", nickname: "x", result: r, endType: 0, goals: g, players: ps }) as unknown as Side;
  return { match: { id: d, date: d, type: 50, sides: [] }, me: side(players, result, goals[0]), opp: side([], result === "승" ? "패" : result === "패" ? "승" : "무", goals[1]) };
};
const times = (k: number, f: (i: number) => Played) => Array.from({ length: k }, (_, i) => f(i));

describe("rowOf", () => {
  it("큰 값을 100, 작은 값의 절반을 0으로 막대를 재고, 차이가 기준보다 작으면 우열을 가리지 않는다", () => {
    expect(rowOf("finishing", 17, 27)).toMatchObject({ better: "b", width: [46, 100] });
    expect(rowOf("rating", 7.3, 7.8).width).toEqual([88, 100]);
    expect(rowOf("pass", 80, 80).width).toEqual([100, 100]);
    expect(rowOf("pass", 81, 84).better).toBeNull();
    expect(rowOf("teamAgainst", 1.5, 1.2).better).toBe("b");
    expect(rowOf("rating", null, 7).width).toEqual([0, 100]);
    expect(rowOf("points", 0, 0).width).toEqual([0, 0]);
  });
});

describe("verdictOf", () => {
  const good = rowOf("finishing", 17, 27);
  it("새 선수가 기준 판 수 미만이면 남은 판 수", () => {
    expect(verdictOf(good, [49, 61], 3)).toEqual({ kind: "wait", left: MIN_SWAP_GAMES - 3 });
  });
  it("목표가 좋아져도 팀 승률이 크게 떨어지면 차이 없음", () => {
    expect(verdictOf(good, [49, 61], 18).kind).toBe("good");
    expect(verdictOf(good, [60, 40], 18).kind).toBe("same");
    expect(verdictOf(rowOf("finishing", 27, 17), [49, 61], 18).kind).toBe("bad");
  });
  it("목표 값이 없으면 팀 승률로 본다", () => {
    expect(verdictOf(rowOf("finishing", null, null), [40, 60], 18).kind).toBe("good");
  });
});

describe("positionSwaps", () => {
  n = 0;
  const bajo = (i: number) => pl(1, RW, 8, { goal: i % 6 === 0 ? 1 : 0, shoot: 2, effectiveShoot: 1 });
  const figo = (i: number) => pl(2, RW, 5, { goal: i % 3 === 0 ? 1 : 0, shoot: 2, effectiveShoot: 1, rating: 8 });
  const list = [
    ...times(20, (i) => game(squad({ [RW]: bajo(i) }), i % 2 ? "승" : "패")),
    // 같은 경기에 LB도 바뀐다
    ...times(12, (i) => game(squad({ [RW]: figo(i), [LB]: pl(3, LB) }), i % 4 ? "승" : "패")),
    { ...game([]), me: { ...game([]).me, players: [] } }, // 몰수: 선수 기록 없음
  ];
  const s = positionSwaps(list, { ranker: new Map([[rankerKey(2, RW), { shoot: 3, goal: 1 } as RankerStats]]) });
  const rw = s.find((x) => x.position === RW)!;

  it("바뀐 자리만, 예전 구간과 지금 구간을 나눈다", () => {
    expect(s.map((x) => x.position)).toEqual([LB, RW]);
    expect(rw).toMatchObject({ kind: "player", before: { spId: 1, grade: 8, games: 20 }, now: { spId: 2, grade: 5, games: 12 } });
  });
  it("공격수 목표는 결정력, 팀 기록과 판정·랭커 값", () => {
    expect(rw.goal).toMatchObject({ key: "finishing", a: 10, b: 17, better: "b" });
    expect(rw.before.record.winRate).toBe(50);
    expect(rw.now.record.winRate).toBe(75);
    expect(rw.verdict.kind).toBe("good");
    expect(rw.ranker).toBe(33);
    expect(rw.toSolid).toBe(18);
  });
  it("같은 경기에 함께 바뀐 자리를 알린다", () => {
    expect(rw.together).toEqual([LB]);
  });
  it("같은 카드 강화만 바뀌면 grade", () => {
    n = 100;
    const g = positionSwaps([...times(3, () => game(squad())), ...times(3, () => game(squad({ 3: pl(101, 3, 8) })))]);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ position: 3, kind: "grade", verdict: { kind: "wait", left: 7 }, beforeShort: true });
  });
  it("자리만 맞바꾼 것은 교체가 아니다: 새로 들어온 선수가 선 자리만 남긴다", () => {
    n = 300;
    const ST = 19; // POS 안의 다른 자리
    // 110(RW)과 111(ST)이 자리를 맞바꾼다 → 교체 없음
    const swapped = squad({ [RW]: pl(111, RW), [ST]: pl(110, ST) });
    const base = squad({ [RW]: pl(110, RW), [ST]: pl(111, ST) });
    expect(positionSwaps([...times(4, () => game(base)), ...times(4, () => game(swapped))])).toEqual([]);
    // 새 선수 7이 RW로 들어오고 110은 ST로 옮겨 111이 빠진다 → RW만 교체
    const fresh = squad({ [RW]: pl(7, RW), [ST]: pl(110, ST) });
    expect(positionSwaps([...times(4, () => game(base)), ...times(4, () => game(fresh))]).map((x) => x.position)).toEqual([RW]);
  });
  it("한쪽이 MIN_SHOWN_GAMES판 미만이면 thin으로 맨 뒤", () => {
    n = 400;
    const g = positionSwaps([...times(2, () => game(squad())), ...times(2, () => game(squad({ [LB]: pl(8, LB) }))), ...times(2, () => game(squad({ [LB]: pl(8, LB), [RW]: pl(9, RW) })))]);
    expect(g.map((x) => [x.position, x.thin])).toEqual([[RW, true], [LB, true]]); // 둘 다 적으면 최근 순
    const h = positionSwaps([...times(4, () => game(squad())), ...times(4, () => game(squad({ [LB]: pl(8, LB) }))), ...times(1, () => game(squad({ [LB]: pl(8, LB), [RW]: pl(9, RW) })))]);
    expect(h.map((x) => [x.position, x.thin])).toEqual([[LB, false], [RW, true]]);
  });
  it("포메이션이 바뀌어 자리가 빠진 경기는 구간을 끊지 않는다", () => {
    n = 200;
    const noRw = squad().filter((x) => x.position !== RW).concat(pl(110, 24));
    const g = positionSwaps([game(squad()), game(noRw), game(squad())]);
    expect(g.find((x) => x.position === RW)).toBeUndefined();
  });
});
