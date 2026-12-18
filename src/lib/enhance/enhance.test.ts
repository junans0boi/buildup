import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CRITICAL, RECOVERY_NONE, RECOVERY_SAME, SUCCESS } from "./data";
import { sellFee } from "./fee";
import { attemptQuantiles, costPerAttempt, effectiveGauge, expectedAttempts, expectedCost, gradeTone, highlights, seededRng, simulate, simulatePath, step, transitions, type EnhanceConfig } from "./model";

const base: EnhanceConfig = { material: 0, gauge: 100, protect: 0 };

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
    for (const cfg of [base, { material: 2, gauge: 63, protect: 0 }, { material: 1, gauge: 100, protect: 1 }]) {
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
  it("100% 보호면 실패해도 제자리라 1/p", () => {
    expect(expectedAttempts(5, 6, { ...base, protect: 1 })).toBeCloseTo(1 / 0.26, 9);
    expect(expectedAttempts(12, 13, { ...base, protect: 1 })).toBeCloseTo(100, 9);
  });
  it("1~4강 시도에는 보호가 걸리지 않는다(공지 6028: 5강->6강부터)", () => {
    expect(expectedAttempts(2, 3, { ...base, protect: 1 })).toBeCloseTo(1.19 / 0.81, 9);
    expect(expectedAttempts(4, 5, { ...base, protect: 0.5 })).toBeCloseTo(expectedAttempts(4, 5, base), 9);
  });
  it("50% 보호: 실패의 절반은 제자리, 절반은 복구표. 없음과 100% 사이", () => {
    const t = transitions(7, { ...base, protect: 0.5 });
    expect(t.find((x) => x.to === 7)!.p).toBeCloseTo(0.93 * 0.5, 12);
    expect(t.find((x) => x.to === 5)!.p).toBeCloseTo(0.93 * 0.5 * 0.21, 12); // 7강 실패 시 5강 21%
    const [none, half, full] = [0, 0.5, 1].map((protect) => expectedAttempts(7, 8, { ...base, protect }));
    expect(half).toBeLessThan(none);
    expect(half).toBeGreaterThan(full);
  });
  it("이미 목표 이상이면 0", () => expect(expectedAttempts(5, 5, base)).toBe(0));
  it("목표가 멀수록 더 든다", () => expect(expectedAttempts(1, 8, base)).toBeGreaterThan(expectedAttempts(1, 7, base)));
});

describe("몬테카를로와 해석해 일치 (시드 고정)", () => {
  const cases: [string, number, number, EnhanceConfig][] = [
    ["일반 1->6", 1, 6, base],
    ["동일 선수 3강 재료(크리티컬 포함) 1->5", 1, 5, { material: 3, gauge: 100, protect: 0 }],
    ["부스트 70% 3->7", 3, 7, { material: 0, gauge: 70, protect: 0 }],
    ["보호권 5->9", 5, 9, { material: 0, gauge: 100, protect: 1 }],
    ["50% 보호 3->8 (5강 미만은 보호 없음)", 3, 8, { material: 0, gauge: 100, protect: 0.5 }],
    ["50% 보호 + 이벤트 25%, 게이지 60% 5->7", 5, 7, { material: 0, gauge: 60, protect: 0.5, event: 25 }],
  ];
  for (const [name, s, g, cfg] of cases) {
    it(name, () => {
      const rng = seededRng(12345);
      const N = 40000;
      let sum = 0;
      for (let i = 0; i < N; i++) sum += simulate(s, g, cfg, rng);
      const exact = expectedAttempts(s, g, cfg);
      expect(Math.abs(sum / N - exact) / exact).toBeLessThan(0.04);
    }, 30_000); // 4만 번 시뮬레이션이라 컴퓨터가 바쁘면 기본 5초를 넘긴다
  }
  it("분위수: 50% 보호 + 이벤트 35%에서도 중앙값·90% 분위수가 시뮬레이션과 맞다", () => {
    const cfg: EnhanceConfig = { material: 0, gauge: 50, protect: 0.5, event: 35 };
    const [med, p90] = attemptQuantiles(4, 7, cfg, [0.5, 0.9]);
    const rng = seededRng(99);
    const N = 20000;
    let h50 = 0;
    let h90 = 0;
    for (let i = 0; i < N; i++) {
      const n = simulate(4, 7, cfg, rng);
      if (n <= med!) h50++;
      if (n <= p90!) h90++;
    }
    expect(h50 / N).toBeGreaterThan(0.49);
    expect(h50 / N).toBeLessThan(0.53);
    expect(h90 / N).toBeGreaterThan(0.89);
    expect(h90 / N).toBeLessThan(0.92);
  });
  it("분위수: 중앙값 시도 안에 도달하는 비율이 약 50%", () => {
    const cfg: EnhanceConfig = { material: 0, gauge: 100, protect: 1 };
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

describe("이벤트 부스트 (비공식: 재료 게이지에 곱한다)", () => {
  it("재료 48% + 이벤트 25% = 60% (FCGG 재료 2.4칸 + 이벤트 0.6칸 = 3칸)", () => {
    expect(effectiveGauge({ ...base, gauge: 48, event: 25 })).toBeCloseTo(60, 12);
    expect(transitions(7, { ...base, gauge: 48, event: 25 })[0].p).toBeCloseTo(0.042, 12);
  });
  it("100%를 넘지 않는다", () => expect(effectiveGauge({ ...base, gauge: 90, event: 35 })).toBe(100));
});

describe("보호 비용", () => {
  it("보호 비용은 확률에 비례하고, 5강 미만 시도에는 붙지 않는다", () => {
    const cfg = { ...base, protect: 0.5 };
    expect(costPerAttempt(7, 100, 1000, cfg)).toBe(600);
    expect(costPerAttempt(4, 100, 1000, cfg)).toBe(100);
  });
  it("기대 비용: 100% 보호로 5강 이상에서 시작하면 기대 시도 x 1회 비용", () => {
    const cfg = { ...base, protect: 1 };
    expect(expectedCost(5, 8, cfg, (i) => costPerAttempt(i, 100, 1000, cfg))).toBeCloseTo(expectedAttempts(5, 8, cfg) * 1100, 6);
  });
  it("기대 비용과 시드 고정 시뮬레이션 평균이 맞다(3->7, 50% 보호)", () => {
    const cfg = { ...base, protect: 0.5 };
    const costAt = (i: number) => costPerAttempt(i, 100, 1000, cfg);
    const rng = seededRng(3);
    const N = 30000;
    let sum = 0;
    for (let k = 0; k < N; k++) for (let cur = 3; cur < 7; ) {
      sum += costAt(cur);
      cur = step(cur, cfg, rng);
    }
    const exact = expectedCost(3, 7, cfg, costAt);
    expect(Math.abs(sum / N - exact) / exact).toBeLessThan(0.03);
  });
});

describe("레퍼런스 대조: FCGG 강화 시뮬 (2026-12-10 화면 값)", () => {
  // FCGG는 선수를 고르면 게이지를 자동 재료 값(7->8 4.3%)으로 맞춘다. 같은 확률로 비교한다.
  const g = 430 / 7;
  it.each([[0, 75000], [0.5, 12000]])("7->8 성공 4.3%%, 보호 %s -> 약 %s회", (protect, fcgg) => {
    expect(Math.abs(expectedAttempts(7, 8, { ...base, gauge: g, protect }) / fcgg - 1)).toBeLessThan(0.03);
  });
  it.each([[5, 6, 0.5, 19.5], [4, 5, 0.5, 6.8], [7, 8, 0.5, 781]])("%i->%i 게이지 100%%, 보호 %s -> %s회", (s, e, protect, fcgg) => {
    expect(Math.abs(expectedAttempts(s, e, { ...base, protect }) / fcgg - 1)).toBeLessThan(0.01);
  });
});

describe("강화 장면 고르기", () => {
  const cfg: EnhanceConfig = { ...base, protect: 0 };
  it("기록이 짧으면 전부 보여 준다", () => {
    const p = { from: [5, 6, 5], to: [6, 5, 6] };
    expect(highlights(p)).toEqual([0, 1, 2]);
  });
  it("긴 기록(5->8)은 10장면 이하, 순서대로, 마지막은 목표 도착", () => {
    const p = simulatePath(5, 8, cfg, seededRng(1));
    expect(p.from.length).toBeGreaterThan(50);
    expect(p.to.at(-1)).toBe(8);
    const h = highlights(p);
    expect(h.length).toBe(10);
    expect(h).toEqual([...h].sort((a, b) => a - b));
    expect(new Set(h).size).toBe(h.length);
    expect(h.at(-1)).toBe(p.from.length - 1);
  });
  it("마지막으로 떨어진 뒤의 성공은 모두 들어가고, 실패 장면도 섞인다", () => {
    const p = simulatePath(5, 8, cfg, seededRng(2));
    const h = highlights(p);
    let lastDrop = -1;
    p.from.forEach((f, i) => p.to[i] < f && (lastDrop = i));
    for (let i = lastDrop + 1; i < p.from.length; i++) if (p.to[i] > p.from[i]) expect(h).toContain(i);
    expect(h.some((i) => p.to[i] <= p.from[i])).toBe(true);
  });
  it("maxSteps에서 멈춘다", () => {
    const p = simulatePath(12, 13, { ...base, gauge: 1 }, seededRng(3), 500);
    expect(p.from.length).toBe(500);
  });
});
