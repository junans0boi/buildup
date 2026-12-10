import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CRITICAL, RECOVERY_NONE, RECOVERY_SAME, SUCCESS } from "./data";
import { sellFee } from "./fee";
import { attemptQuantiles, expectedAttempts, gradeTone, seededRng, simulate, transitions, type EnhanceConfig } from "./model";

const base: EnhanceConfig = { material: 0, gauge: 100, protect: false };

describe("공식 확률 데이터", () => {
  it("복구표 합은 100%", () => {
    for (const r of [...Object.values(RECOVERY_NONE), ...Object.values(RECOVERY_SAME)]) {
      expect(r.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
    }
  });
  it("docs/data CSV와 값이 같다", () => {
    const rows = (f: string) =>
      readFileSync(`docs/data/${f}`, "utf8")
        .split("\n")
        .filter((l) => l && !l.startsWith("#"))
        .slice(1)
        .map((l) => l.split(",").map(Number));
    for (const [from, , s] of rows("enhance_success.csv")) expect(SUCCESS[from]).toBe(s);
    for (const [t, m, c] of rows("enhance_critical.csv")) expect(CRITICAL[`${t},${m}`]).toBe(c);
    for (const [t, ...r] of rows("enhance_recovery_none.csv")) expect(RECOVERY_NONE[t]).toEqual(r.slice(0, t));
    for (const [t, m, ...r] of rows("enhance_recovery_same.csv")) expect(RECOVERY_SAME[`${t},${m}`]).toEqual(r.slice(0, t));
  });
});

describe("전이 확률", () => {
  it("모든 경우의 확률 합은 1", () => {
    for (const cfg of [base, { material: 2, gauge: 63, protect: false }, { material: 1, gauge: 100, protect: true }]) {
      for (let i = 1; i <= 12; i++) expect(transitions(i, cfg).reduce((a, t) => a + t.p, 0)).toBeCloseTo(1);
    }
  });
  it("게이지는 성공 확률에 곱해진다", () => {
    expect(transitions(4, { ...base, gauge: 80 })[0].p).toBeCloseTo(0.4); // 50% x 80%
  });
});

describe("기대 시도 횟수 (손계산)", () => {
  it("1강->2강은 100%라 1번", () => expect(expectedAttempts(1, 2, base)).toBeCloseTo(1));
  it("2강->3강: 실패하면 1강으로 떨어져 1번 더 든다. E = 1 + 0.19*(1 + E)", () => {
    expect(expectedAttempts(2, 3, base)).toBeCloseTo(1.19 / 0.81, 9);
  });
  it("보호권을 쓰면 실패해도 제자리라 1/p", () => {
    expect(expectedAttempts(2, 3, { ...base, protect: true })).toBeCloseTo(1 / 0.81, 9);
    expect(expectedAttempts(12, 13, { ...base, protect: true })).toBeCloseTo(100, 9);
  });
  it("이미 목표 이상이면 0", () => expect(expectedAttempts(5, 5, base)).toBe(0));
  it("목표가 멀수록 더 든다", () => expect(expectedAttempts(1, 8, base)).toBeGreaterThan(expectedAttempts(1, 7, base)));
});

describe("몬테카를로와 해석해 일치 (시드 고정)", () => {
  const cases: [string, number, number, EnhanceConfig][] = [
    ["일반 1->6", 1, 6, base],
    ["동일 선수 3강 재료(크리티컬 포함) 1->5", 1, 5, { material: 3, gauge: 100, protect: false }],
    ["부스트 70% 3->7", 3, 7, { material: 0, gauge: 70, protect: false }],
    ["보호권 5->9", 5, 9, { material: 0, gauge: 100, protect: true }],
  ];
  for (const [name, s, g, cfg] of cases) {
    it(name, () => {
      const rng = seededRng(12345);
      const N = 40000;
      let sum = 0;
      for (let i = 0; i < N; i++) sum += simulate(s, g, cfg, rng);
      const exact = expectedAttempts(s, g, cfg);
      expect(Math.abs(sum / N - exact) / exact).toBeLessThan(0.04);
    });
  }
  it("분위수: 중앙값 시도 안에 도달하는 비율이 약 50%", () => {
    const cfg: EnhanceConfig = { material: 0, gauge: 100, protect: true };
    const [med] = attemptQuantiles(5, 9, cfg, [0.5]);
    const rng = seededRng(7);
    const N = 20000;
    let hit = 0;
    for (let i = 0; i < N; i++) if (simulate(5, 9, cfg, rng) <= med!) hit++;
    expect(hit / N).toBeGreaterThan(0.5);
    expect(hit / N).toBeLessThan(0.56);
  });
});

describe("수수료", () => {
  it("기본 40%: 1000 -> 수수료 400, 받는 돈 600", () => expect(sellFee(1000)).toEqual({ rate: 0.4, fee: 400, receive: 600 }));
  it("PC방 30%는 할인율이다: 수수료율 28%", () => expect(sellFee(1000, { pcbang: true }).fee).toBe(280));
  it("TOP 20% 할인: 수수료율 32%", () => expect(sellFee(1000, { top: true }).fee).toBe(320));
  it("PC방 + TOP은 더해서 50% 할인: 20%", () => expect(sellFee(1000, { pcbang: true, top: true }).fee).toBe(200));
  it("쿠폰도 더한다: PC방 + TOP + 쿠폰 30% -> 8%", () => expect(sellFee(1000, { pcbang: true, top: true, coupon: 30 }).fee).toBe(80));
  it("할인 합이 100%를 넘어도 수수료는 0 아래로 안 간다", () => expect(sellFee(1000, { pcbang: true, top: true, coupon: 50 }).fee).toBe(0));
  it("소수점은 수수료 버림", () => expect(sellFee(999, { pcbang: true }).fee).toBe(279));
});

describe("강화 배지 색", () => {
  it("1강 무색, 2~4 동, 5~7 은, 8~10 금, 11~13 백금", () => {
    expect([1, 2, 4, 5, 7, 8, 10, 11, 13].map(gradeTone)).toEqual(["", "bronze", "bronze", "silver", "silver", "gold", "gold", "plat", "plat"]);
  });
});

describe("한 단계 기대 시도 (보호 없음, 게이지 100%)", () => {
  // 레퍼런스 대조: 같은 공식 표로 계산한 값과 일치 확인(docs/reference-audit.md)
  it.each([[2, 1.469], [3, 2.754], [5, 35.1], [7, 4028], [12, 3.558e11]])("%i강 -> 다음 강", (i, e) => {
    expect(expectedAttempts(i, i + 1, base) / e).toBeCloseTo(1, 3);
  });
});
