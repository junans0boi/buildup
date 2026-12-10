import { describe, expect, it } from "vitest";
import type { Stats } from "../ovr";
import { bestTraining, trainingReason, trainingSlots } from "./training";

// 해리 케인 WS(848202126) ST 능력치. docs/competitors/training-tactics.md 3장(가중 합 12,053 → ST 120, 다음까지 47).
const kane: Stats = {
  "골 결정력": 126, "위치 선정": 123, "볼 컨트롤": 118, "슛 파워": 125, 헤더: 121, "반응 속도": 117, 드리블: 117,
  몸싸움: 116, 속력: 115, "짧은 패스": 111, 가속력: 115, "중거리 슛": 125, "발리 슛": 123,
};

describe("trainingSlots", () => {
  it("10강 이하 5칸, 11강 이상 6칸", () => {
    expect([1, 10, 11, 13].map(trainingSlots)).toEqual([5, 5, 6, 6]);
  });
});

describe("bestTraining", () => {
  it("1강: ST 120, 다음까지 47점", () => {
    const p = bestTraining(kane, "ST", 1)!;
    expect(p.before).toBe(120);
    expect(p.toNext).toBe(47);
  });
  it("10강: 가중치 상위 5개 +2 → 139에서 140, 1,287개 중 1,266개가 같은 OVR", () => {
    const p = bestTraining(kane, "ST", 10)!;
    expect(p.picks.map((x) => x.stat)).toEqual(["골 결정력", "위치 선정", "헤더", "볼 컨트롤", "슛 파워"]);
    expect(p.picks.every((x) => x.add === 2)).toBe(true);
    expect([p.before, p.after, p.gain]).toEqual([139, 140, 122]);
    expect([p.combos, p.bestCombos]).toEqual([1287, 1266]);
  });
  it("11강: 6칸, 반응 속도 추가 → 141에서 142, 모든 조합이 같은 OVR", () => {
    const p = bestTraining(kane, "ST", 11)!;
    expect(p.picks).toHaveLength(6);
    expect(p.picks[5].stat).toBe("반응 속도");
    expect([p.before, p.after, p.gain]).toEqual([141, 142, 138]);
    expect([p.combos, p.bestCombos]).toEqual([1716, 1716]);
  });
  it("가중치 능력치가 칸 수보다 적어도(GK 6개) 동작", () => {
    const gk: Stats = { "GK 다이빙": 100, "GK 핸들링": 100, "GK 위치 선정": 100, "GK 반응속도": 100, "반응 속도": 100, "GK 킥": 100 };
    const p = bestTraining(gk, "GK", 13)!;
    expect(p.picks).toHaveLength(6);
    expect(p.combos).toBe(1);
    expect(p.after - p.before).toBe(2);
  });
  it("능력치가 빠지면 null", () => {
    expect(bestTraining({ "골 결정력": 100 }, "ST", 1)).toBeNull();
  });
});

describe("trainingReason", () => {
  it("가장 큰 가중치를 문장으로 말한다", () => {
    const lines = trainingReason(bestTraining(kane, "ST", 10)!, "ST");
    expect(lines[0]).toContain("골 결정력의 OVR 가중치(18)가 가장 커요");
    expect(lines[1]).toContain("OVR이 1 올라요");
    expect(lines[2]).toContain("1287개 조합 중 1266개");
  });
});
