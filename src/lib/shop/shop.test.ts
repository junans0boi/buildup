import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRODUCTS, WEBSHOP } from "./data";
import { atLeastOnce, bestBasket, bySn, itemValue, chanceAtLeast, expectedValue, floor, outcomes, perFc } from "./model";

describe("넥슨 확률 데이터", () => {
  it("상품마다 확률 합은 100%", () => {
    for (const p of PRODUCTS) expect(p.rows.reduce((s, r) => s + r.count * r.percent, 0)).toBeCloseTo(100, 4);
  });
  it("docs/data CSV와 값이 같다", () => {
    const lines = readFileSync("docs/data/shop_probability.csv", "utf8").split("\n").filter((l) => l && !l.startsWith("#")).slice(1);
    const rows = lines.map((l) => (l.match(/("[^"]*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "")));
    expect(rows.length).toBe(PRODUCTS.reduce((s, p) => s + p.rows.length, 0));
    const seen: Record<string, number> = {};
    for (const [sn, item, count, percent, bp, ref] of rows) {
      const i = (seen[sn] = (seen[sn] ?? -1) + 1);
      const r = bySn(+sn)!.rows[i];
      expect(r).toEqual({ item, count: +count, percent: +percent, ...(bp && { bp: +bp }), ...(ref && { ref: +ref }) });
    }
  });
  it("ref는 모두 있는 상품을 가리킨다", () => {
    for (const p of PRODUCTS) for (const r of p.rows) if (r.ref) expect(bySn(r.ref)).toBeDefined();
  });
});

describe("기댓값", () => {
  it("행운의 BP 카드(1억~2억) = 2억x27% + 1.4억x55% + 1억x18% = 1.49억", () => {
    const o = outcomes(bySn(25898)!, {});
    expect(expectedValue(o)).toBeCloseTo(149_000_000);
    expect(o.every((x) => x.known)).toBe(true);
    expect(floor(o)).toEqual({ min: 100_000_000, p: 0.18 });
    expect(chanceAtLeast(o, expectedValue(o))).toBeCloseTo(0.27);
  });
  it("반반 상자: 안에 든 상품 기댓값을 끌어오고, 모르는 선수팩은 0으로 두고 known=false", () => {
    const box = bySn(25913)!;
    const o = outcomes(box, {});
    expect(o[1]).toEqual({ p: 0.5, v: 1_000_000_000, known: true });
    expect(o[0].known).toBe(false);
    expect(expectedValue(o)).toBeCloseTo(500_000_000);
  });
  it("선수팩 줄 가치를 넣으면 상자까지 전파된다", () => {
    const pack = bySn(25894)!;
    const values = Object.fromEntries(pack.rows.map((_, i) => [`25894:${i}`, 1_000_000_000]));
    expect(expectedValue(outcomes(pack, values))).toBeCloseTo(1_000_000_000);
    expect(expectedValue(outcomes(bySn(25913)!, values))).toBeCloseTo(1_000_000_000);
  });
  it("사용자 입력이 정해진 BP보다 우선", () => {
    expect(expectedValue(outcomes(bySn(25903)!, { "25903:0": 5 }))).toBe(5);
  });
});

describe("효율과 반복 확률", () => {
  it("FC당 효율 = 기댓값 / 가격, 가격 0이면 null", () => {
    expect(perFc(149_000_000, 1000)).toBe(149_000);
    expect(perFc(1, 0)).toBeNull();
  });
  it("n번 열어 한 번 이상", () => {
    expect(atLeastOnce(0.5, 1)).toBe(0.5);
    expect(atLeastOnce(0.5, 2)).toBe(0.75);
    expect(atLeastOnce(0.1, 0)).toBe(0);
    expect(atLeastOnce(1, 3)).toBe(1);
  });
});

describe("웹샵 상품", () => {
  it("docs/data/shop_webshop.csv와 값이 같다", () => {
    const lines = readFileSync("docs/data/shop_webshop.csv", "utf8").split("\n").filter((l) => l && !l.startsWith("#")).slice(1);
    const rows = lines.map((l) => (l.match(/("[^"]*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "")));
    const flat = WEBSHOP.flatMap((it) => it.parts.map((p) => [it.name, `${it.fc}`, `${it.limit?.n ?? ""}`, it.limit?.per ?? "", it.until ?? "", `${p.sn ?? ""}`, p.name, `${p.qty}`]));
    expect(rows.map((r) => r.slice(0, 8))).toEqual(flat);
  });
  it("BP 카드 1만 = 1만, 눈꽃 설탕 단지 = 설탕을 BP 카드로 바꾼 기댓값", () => {
    const by = (n: string) => WEBSHOP.find((it) => it.name === n)!;
    expect(itemValue(by("BP 카드 1만"), {})).toEqual({ ev: 10_000, known: true, missing: [] });
    // 80억x0.02% + 14.4억x0.3% + 4.8억x1.5% + 1.2억x38.9% + 6000만x59.28% (쓸돌 코인은 0)
    const jar = itemValue(by("[쓸돌] 눈꽃 설탕 단지"), {});
    expect(jar.known).toBe(true);
    expect(jar.ev).toBeCloseTo(95_368_000);
    expect(itemValue(by("[쓸돌][5개묶음] 눈꽃 설탕 단지"), {}).ev).toBeCloseTo(5 * 95_368_000);
  });
  it("확률표를 옮기지 않은 선수팩은 모름, 직접 넣은 값이 있으면 그 값", () => {
    const pack = WEBSHOP.find((it) => it.name.includes("Top Price 6530"))!;
    expect(itemValue(pack, {})).toMatchObject({ known: false, missing: [pack.parts[0].name] });
    expect(itemValue(pack, {}, 130_000)).toEqual({ ev: 130_000, known: true, missing: [] });
  });
});

describe("내 FC로 살 조합", () => {
  const brute = (items: { fc: number; ev: number; max?: number }[], budget: number) => {
    let best = 0;
    const go = (i: number, left: number, ev: number) => {
      if (i === items.length) return void (best = Math.max(best, ev));
      for (let n = 0; n <= (items[i].max ?? 99) && n * items[i].fc <= left; n++) go(i + 1, left - n * items[i].fc, ev + n * items[i].ev);
    };
    go(0, budget, 0);
    return best;
  };
  it("효율 순으로 채우는 것보다 나은 조합을 찾는다", () => {
    // 효율 1위(10/6)만 사면 6 FC에 10, 남은 4 FC는 못 씀. 5+5로 사면 16
    const r = bestBasket([{ fc: 6, ev: 10 }, { fc: 5, ev: 8 }], 10);
    expect(r).toEqual({ counts: [0, 2], fc: 10, ev: 16 });
  });
  it("구매 제한을 지킨다", () => {
    const r = bestBasket([{ fc: 100, ev: 1000, max: 1 }, { fc: 100, ev: 10 }], 500);
    expect(r.counts).toEqual([1, 4]);
  });
  it("가치 0·가격 0 상품은 사지 않고, 돈이 모자라면 빈 조합", () => {
    expect(bestBasket([{ fc: 0, ev: 5 }, { fc: 10, ev: 0 }], 100)).toEqual({ counts: [0, 0], fc: 0, ev: 0 });
    expect(bestBasket([{ fc: 990, ev: 5 }], 500).counts).toEqual([0]);
  });
  it("무작위 작은 경우 전수 탐색과 같다", () => {
    let seed = 7;
    const rnd = (n: number) => ((seed = (seed * 48271) % 2147483647) % n);
    for (let t = 0; t < 200; t++) {
      const items = Array.from({ length: 1 + rnd(4) }, () => ({ fc: 10 * (1 + rnd(9)), ev: 1 + rnd(100), ...(rnd(2) ? { max: rnd(4) } : {}) }));
      const budget = 10 * rnd(30);
      const r = bestBasket(items, budget);
      expect(r.fc).toBeLessThanOrEqual(budget);
      r.counts.forEach((n, i) => expect(n).toBeLessThanOrEqual(items[i].max ?? Infinity));
      expect(r.ev).toBeCloseTo(brute(items, budget));
    }
  });
  it("실제 상품, 보유 10,000 FC: 5개묶음 설탕 단지 1개 + BP 카드 1만 1개", () => {
    const known = WEBSHOP.map((it) => ({ fc: it.fc, ev: itemValue(it, {}).known ? itemValue(it, {}).ev : 0, max: it.limit?.n }));
    const r = bestBasket(known, 10_000);
    const bought = Object.fromEntries(r.counts.flatMap((n, i) => (n ? [[WEBSHOP[i].name, n]] : [])));
    expect(bought).toEqual({ "[쓸돌][5개묶음] 눈꽃 설탕 단지": 1, "BP 카드 1만": 1 });
    expect(r.fc).toBe(10_000);
  });
});
