import { describe, expect, it } from "vitest";
import { seededRng } from "../enhance/model";
import raw from "./special-data.json";
import {
  bagMean, CELLS, coinValue, copyTable, draw, hintOf, keyMean, ledgerMean, luckOf, makeBag, meanOf, NO_BOOST, offersNow, openKey,
  simKeys, simLedger, sumOf, tableMean, THEMES, VAULT, WINTER, type Entry, type Pick,
} from "./special";

const T = raw.T as unknown as Record<string, { x?: [number | string, number, number][]; r?: [number, number][] }>;
const [special, normal] = WINTER.games;
const PACKS: Pick[] = ["pack", "pack", "pack"];
const eok = (n: number) => +(n / 1e8).toFixed(2);

describe("확률표", () => {
  it("모든 표의 확률 합이 100%고, 안에 든 상자 표가 다 있다", () => {
    for (const [sn, { x, r }] of Object.entries(T)) {
      const sum = r ? r.reduce((s, [p, n]) => s + p * n, 0) : x!.reduce((s, q) => s + q[2], 0);
      if (!x?.every((q) => q[2] === 100)) expect(sum, sn).toBeCloseTo(100, 1);
      for (const [c] of x ?? []) if (typeof c === "number") expect(T[c], `${sn} → ${c}`).toBeDefined();
    }
  });

  it("상자 평균이 조사 문서와 같다(억)", () => {
    expect([25905, 25906, 25907, 25908, 25909].map((sn) => eok(meanOf(sn)))).toEqual([19.11, 6.28, 3.82, 2.52, 4.61]);
  });

  it("뽑기를 많이 하면 계산한 평균에 가까워진다", () => {
    const rng = seededRng(3);
    for (const sn of [25906, 25912, 25771]) {
      let s = 0;
      for (let i = 0; i < 60_000; i++) s += sumOf(draw(sn, rng));
      expect(s / 60_000 / meanOf(sn), String(sn)).toBeCloseTo(1, 1);
    }
  });

  it("테마가 쓰는 표가 다 있고, 상자 설명을 읽는다", () => {
    for (const t of THEMES) {
      const sns = t.kind === "board"
        ? [...t.games.flatMap((g) => g.grades.flatMap((x) => [x.pack, x.bp])), ...t.coins.flatMap((c) => [c.sn, c.copy?.sn])]
        : [t.copySn, ...t.exchange.flatMap((x) => [x.sn, x.second?.cheer])];
      for (const sn of sns) if (sn != null) expect(T[sn], String(sn)).toBeDefined();
    }
    expect(hintOf(25905)).toBe("DR 11강 기회");
    expect(hintOf(25901)).toBe("7.5억~15억");
  });
});

describe("판", () => {
  const count = (bag: { k: string; sn: number }[]) =>
    bag.reduce<Record<string, number>>((m, c) => ({ ...m, [`${c.k}:${c.sn}`]: (m[`${c.k}:${c.sn}`] ?? 0) + 1 }), {});

  it("스페셜 49칸: 고른 자리만 바뀌고 S·A·B는 정해져 있다", () => {
    expect(count(makeBag(special, ["bp", "pack", "bp"], seededRng(1)))).toEqual({
      "SSS:25901": 1, "SS:25906": 1, "SS:25900": 1, "S:25907": 3, "S:25899": 3, "A:25908": 5, "A:25898": 5, "B:25897": 30,
    });
  });

  it("일반 49칸: SSS 9칸을 세 자리가 3칸씩 나눈다", () => {
    expect(count(makeBag(normal, ["bp", "pack", "pack"], seededRng(1)))).toEqual({ "SSS:25896": 3, "SSS:25909": 6, "A:25895": 40 });
  });

  it("새 판 1칸 평균: 스페셜 1.88억, 일반 1.14억", () => {
    expect(eok(bagMean(makeBag(special, PACKS, seededRng(1))))).toBe(1.88);
    expect(eok(bagMean(makeBag(normal, PACKS, seededRng(1))))).toBe(1.14);
  });

  it("코인 1·5·15개짜리 BP 카드는 코인당 값이 같다", () => {
    for (const c of WINTER.coins.filter((x) => [1, 5, 15].includes(x.n))) expect(meanOf(c.sn!) / c.n).toBeCloseTo(coinValue(WINTER), 0);
  });

  it("천장: 한 판 49칸을 다 열면 SSS까지 전부 나와 코인 합이 늘 같다", () => {
    const led: Entry[] = Array.from({ length: CELLS }, () => ({ board: 1, game: special, picks: PACKS, coin: true }));
    const all = (15 + 5 * 2 + 3 * 6 + 2 * 10 + 30) * coinValue(WINTER);
    expect(simLedger(WINTER, led, seededRng(5))).toBeCloseTo(all, -2);
    expect(ledgerMean(WINTER, led)).toBeCloseTo(all, -2);
  });

  it("리셋한 판은 따로 센다: 판마다 한 칸씩이면 SSS가 여러 번 나올 수 있다", () => {
    const led = (same: boolean): Entry[] => Array.from({ length: CELLS }, (_, i) => ({ board: same ? 0 : i, game: special, picks: PACKS, coin: true }));
    const rng = seededRng(8);
    expect(new Set(Array.from({ length: 20 }, () => Math.round(simLedger(WINTER, led(true), rng)))).size).toBe(1);
    expect(new Set(Array.from({ length: 20 }, () => Math.round(simLedger(WINTER, led(false), rng)))).size).toBeGreaterThan(1);
  });
});

describe("상품", () => {
  it("할인 10번을 다 사면 정가가 나온다", () => {
    const o = special.offers;
    expect(offersNow(o, [0, 0, 0, 0]).map((x) => [x.fc, x.left])).toEqual([[1900, 10], [7500, null], [14900, null]]);
    expect(offersNow(o, [10, 0, 0, 0]).map((x) => x.fc)).toEqual([2100, 7500, 14900]);
  });
});

describe("금고", () => {
  it("열쇠 확률 합은 100%", () => {
    expect(VAULT.keys.reduce((s, k) => s + k.percent, 0)).toBeCloseTo(100);
  });

  it("11칸이 차면 다음 상자에 배수가 붙고, 1개가 나오면 4칸부터 다시 시작한다", () => {
    const low = () => 0.99; // 열쇠 1개
    let s = NO_BOOST;
    for (let i = 0; i < 11; i++) {
      const r = openKey(VAULT, s, low);
      expect(r.m).toBe(1);
      s = r.next;
    }
    expect(openKey(VAULT, s, low)).toEqual({ k: 1, m: 2, next: { gauge: 4, turn: 1 } });
    expect(openKey(VAULT, { gauge: 11, turn: 7 }, () => 0.3)).toEqual({ k: 3, m: 5, next: { gauge: 1, turn: 8 } });
  });

  it("열쇠 평균: 계산과 시뮬레이션이 맞고, 오래 하면 상자당 3.12개", () => {
    const rng = seededRng(4);
    let s = 0;
    for (let i = 0; i < 20_000; i++) s += simKeys(VAULT, 30, rng);
    expect(s / 20_000 / keyMean(VAULT, 30)).toBeCloseTo(1, 1);
    expect((keyMean(VAULT, 3000) - keyMean(VAULT, 2000)) / 1000).toBeCloseTo(3.12, 2);
  });

  it("복사기 표를 읽는다", () => {
    expect(copyTable(24899)[0]).toEqual([4, 0.1]);
    expect(tableMean(copyTable(25923))).toBeCloseTo(14.7);
  });
});

describe("내 운", () => {
  it("많이 받을수록 앞 등수, 끝에서도 1~99%", () => {
    const sim = (r: () => number) => r() * 100;
    expect(luckOf(1000, 1, sim)).toMatchObject({ percent: 1, rank: 1, me: 29 });
    expect(luckOf(-1, 1, sim)).toMatchObject({ percent: 99, rank: 2000, me: 0 });
    expect(luckOf(50, 1, sim).percent).toBeGreaterThan(45);
    expect(luckOf(50, 1, sim).percent).toBeLessThan(55);
  });
});
