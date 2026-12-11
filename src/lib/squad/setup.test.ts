import { describe, expect, it } from "vitest";
import { blankSetup, coachPatch, enforce, recoFor, planFor, setCount, setMax, stepTrain, traitIcon, traitsFor, trainDelta, usedSlots } from "./setup";

describe("슬롯 규칙", () => {
  it("10강 이하 5칸(코치 3·신규특성·특성), 11강부터 11강 특성 1칸 추가", () => {
    expect(setMax(1)).toBe(5);
    expect(setMax(11)).toBe(6);
  });
  it("11강 칸 코치를 3칸에 넣으면 11강 칸은 비운다", () => {
    const s = { ...blankSetup(), c11: "x" };
    expect(coachPatch(s, ["x", null, null])).toEqual({ coach: ["x", null, null], c11: null });
    expect(coachPatch(s, ["y", null, null]).c11).toBe("x");
  });
  it("11강에서 10강으로 내리면 11강 특성만 비우고 집중훈련은 OVR 비중 낮은 것부터 뺀다", () => {
    const s = { ...blankSetup(), coach: ["a", "b", null], c11: "c", gold: "d", trait: "e", train: planFor("ST", 11, "ovr") };
    expect(usedSlots(s.train)).toBe(6);
    const { setup, notes } = enforce(s, 10, "ST");
    expect([setup.c11, setup.gold, setup.trait]).toEqual([null, "d", "e"]);
    expect(setCount(setup)).toBe(4);
    expect(usedSlots(setup.train)).toBe(5);
    expect(setup.train["골 결정력"]).toBe(2);
    expect(notes).toHaveLength(2);
  });
});

describe("집중훈련", () => {
  it("칸이 다 차면 새 능력치는 못 넣고, +2를 넘지 않는다", () => {
    const full = planFor("ST", 5, "ovr");
    expect(stepTrain(full, "커브", 1, 5)).toBe(full);
    expect(stepTrain(full, "골 결정력", 1, 5)).toBe(full);
    expect(stepTrain(full, "골 결정력", -1, 5)["골 결정력"]).toBe(1);
    expect(stepTrain({ 커브: 1 }, "커브", -1, 5)).toEqual({});
  });
  it("공식경기는 속력·가속력부터, 감독모드는 위치 선정·반응 속도부터", () => {
    expect(Object.keys(planFor("ST", 5, "pub")).slice(0, 2)).toEqual(["속력", "가속력"]);
    expect(Object.keys(planFor("ST", 5, "mgr")).slice(0, 2)).toEqual(["위치 선정", "반응 속도"]);
    expect(Object.keys(planFor("GK", 11, "pub"))).toHaveLength(6);
  });
  it("훈련 없는 배분은 OVR을 바꾸지 않고, OVR 집중은 내림을 반영한다", () => {
    const stats = { "골 결정력": 100, "위치 선정": 100, 헤더: 100, "볼 컨트롤": 100, "슛 파워": 100, "반응 속도": 100, 드리블: 100, "짧은 패스": 100, 몸싸움: 100, 속력: 100, 가속력: 100, "중거리 슛": 100, "발리 슛": 100 };
    expect(trainDelta(stats, "ST", 1, {})).toBe(0);
    // ST 상위 5개 가중치 합 61 × 2 = 122점 → OVR +1
    expect(trainDelta(stats, "ST", 1, planFor("ST", 1, "ovr"))).toBe(1);
  });
});

describe("특성 목록", () => {
  it("아이콘 주소와 GK 구분", () => {
    expect(traitIcon("근거리 슛 향상")).toMatch(/training_trait_icon_000\.png$/);
    expect(traitIcon("예리한 감아차기")).toMatch(/traits\/trait_icon_13\.png$/);
    expect(traitIcon("칩슛 선호")).toBeNull();
    expect(traitsFor("coach", "GK").every((t) => t.gk)).toBe(true);
    expect(traitsFor("gold", "ST").some((t) => t.name === "아크로바틱 피니셔")).toBe(true);
    expect(traitsFor("trait", "ST").some((t) => t.name.startsWith("GK"))).toBe(false);
  });
});

describe("빌드업 기준 추천표", () => {
  const ALL = ["ST", "CF", "LF", "RF", "LW", "RW", "CAM", "LM", "RM", "CM", "CDM", "LWB", "RWB", "LB", "RB", "CB", "GK"] as const;
  it("모든 자리·경기 종류에서 그 자리에 고를 수 있는 이름만 3개씩 추천한다", () => {
    for (const pos of ALL) for (const mode of ["pub", "mgr"] as const) for (const kind of ["coach", "gold"] as const) {
      const names = new Set(traitsFor(kind, pos).map((t) => t.name)), r = recoFor(pos, mode, kind, []);
      expect(r).toHaveLength(3);
      for (const x of r) expect(names.has(x.name), `${pos} ${mode} ${x.name}`).toBe(true);
    }
  });
  it("이미 가진 특성은 건너뛰고 다음 순위를 고른다", () => {
    const first = recoFor("ST", "pub", "gold", [])[0].name;
    const r = recoFor("ST", "pub", "gold", [first]);
    expect(r.map((x) => x.name)).not.toContain(first);
    expect(r).toHaveLength(3);
  });
  it("11강 특성 추천은 3칸에 넣은 코치와 겹치지 않는다", () => {
    for (const pos of ALL) for (const mode of ["pub", "mgr"] as const) {
      const combo = recoFor(pos, mode, "coach", []).map((x) => x.name);
      const c11 = recoFor(pos, mode, "coach", combo);
      expect(c11.length).toBeGreaterThan(0);
      for (const x of c11) expect(combo).not.toContain(x.name);
    }
  });
  it("풀백은 자기 쪽 측면 수비 강화", () => {
    expect(recoFor("LB", "pub", "coach", [])[0].name).toBe("좌측 수비 강화");
    expect(recoFor("RWB", "mgr", "coach", [])[0].name).toBe("우측 수비 강화");
  });
});
