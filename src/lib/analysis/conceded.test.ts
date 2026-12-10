import { describe, expect, it } from "vitest";
import type { Shot, Side } from "../nexon/record";
import type { Played } from "../record/stats";
import { concededPatterns, timeBucket, zoneOf } from "./conceded";

const H2 = 2 ** 24;
const goal = (sec: number, type = 1, inPenalty = true, y = 0.5): Shot => ({ time: sec, x: 0.9, y, type, result: 3, assist: false, inPenalty });
const miss = (): Shot => ({ ...goal(0), result: 2 });
const game = (oppShots: Shot[], endType = 0): Played => ({ match: { id: "x", date: "", type: 50, sides: [] }, me: { endType } as Side, opp: { endType: 0, shots: oppShots } as unknown as Side });

describe("묶는 기준", () => {
  it("15분 단위, 후반은 45분부터, 연장은 따로", () => {
    expect(timeBucket(0)).toBe("0~15분");
    expect(timeBucket(44)).toBe("30~45분");
    expect(timeBucket(80)).toBe("75~90분");
    expect(timeBucket(95)).toBe("연장");
  });
  it("박스 밖, 박스 안 정면(골 에어리어 폭), 박스 안 측면", () => {
    expect(zoneOf(goal(0, 1, false))).toBe("박스 밖");
    expect(zoneOf(goal(0, 1, true, 0.4))).toBe("박스 안 정면");
    expect(zoneOf(goal(0, 1, true, 0.2))).toBe("박스 안 측면");
  });
});

describe("concededPatterns", () => {
  const list = [
    game([goal(H2 + 31 * 60, 3), goal(H2 + 40 * 60, 3, true, 0.2), miss()]), // 76분, 85분 헤더
    game([goal(10 * 60, 2, false), goal(H2 + 35 * 60, 1)]), // 10분 감아차기 박스 밖, 80분
    game([goal(H2 + 32 * 60, 3)]), // 77분 헤더
    game([goal(1, 1), goal(2, 1), goal(3, 1)], 2), // 내가 몰수패: 뺀다
  ];
  const r = concededPatterns(list);
  it("상대 골만, 몰수 경기는 빼고 센다", () => {
    expect(r.total).toBe(5);
    expect(r.byTime[0]).toEqual({ dim: "시간대", key: "75~90분", count: 4, share: 80 });
    expect(r.byType[0]).toMatchObject({ key: "헤더", count: 3, share: 60 });
    expect(r.byZone[0]).toMatchObject({ key: "박스 안 정면", count: 3 });
  });
  it("세 묶음에서 가장 많은 것 하나씩, 많은 순", () => {
    expect(r.top.map((g) => g.key)).toEqual(["75~90분", "헤더", "박스 안 정면"]);
  });
  it("먹은 골이 적으면 결론을 내지 않는다", () => {
    expect(concededPatterns(list.slice(2)).top).toEqual([]);
  });
});
