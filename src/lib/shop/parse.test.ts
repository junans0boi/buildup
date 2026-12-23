import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { packValue, type PackCtx } from "./pack";
import { parsePlayerList, parseProbList, parseProbTable, parseSeasons, parseShopList, seasonKey, type ProbTable } from "./parse";
import { fixed, listNeed, mean, rankDist, spec, summarize, times, topValues } from "./value";

const read = (f: string) => readFileSync(join(__dirname, "testdata", f), "utf8");

describe("웹샵 목록 (12-21 응답)", () => {
  const list = parseShopList(read("shop-list.html"), new Date("2026-12-21T09:00:00Z"));
  const by = (pid: number) => list.find((p) => p.pid === pid)!;
  it("이름·가격·구매 제한·끝 시각·이미지·구성품", () => {
    expect(list).toHaveLength(7);
    expect(by(44761)).toEqual({
      pid: 44761, name: "[쓸돌][50억 기회] 윈터 금고", fc: 7900, lim: 2, per: "계정", starts: null, until: "2026-12-23T08:00:00+09:00",
      img: "https://fco.dn.nexoncdn.co.kr/live/externalAssets/shop/items/usePack/201711237.png",
      parts: [{ name: "[50억 기회] 윈터 금고", qty: 1 }, { name: "[블랙페스타] 쓸돌 코인", qty: 16 }],
    });
  });
  it("기간 표시 두 가지와 해 넘김, 끝 없는 상품, 월 제한", () => {
    expect(by(44747)).toMatchObject({ starts: "2026-11-26T08:00:00+09:00", until: "2026-12-30T23:59:00+09:00", lim: null });
    expect(by(44747).parts).toContainEqual({ name: "DR Top Price ALL (1~7강)", qty: 2 });
    expect(by(48222)).toMatchObject({ fc: 100, lim: 50, per: "월", until: "2027-01-01T00:00:00+09:00" });
    expect(by(48227)).toMatchObject({ until: null, starts: "2026-08-27T08:00:00+09:00" });
    expect(by(42892).fc).toBe(20);
  });
  it("마감 당일 'D0' 표시도 읽는다", () => {
    const d0 = parseShopList(read("shop-list.html").replaceAll("기간제한 D-2", "기간제한 D0"), new Date("2026-12-22T15:10:00Z"));
    expect(d0.find((p) => p.pid === 44761)!.until).toBe("2026-12-23T08:00:00+09:00");
  });
});

describe("확률표 (iteminfo)", () => {
  it("목록: sn과 이름", () => {
    expect(parseProbList(read("probability-list.html"))).toEqual([[25982, "[50억 기회] 윈터 금고"], [25981, "행운의 BP 카드 (5000만~1.5억)"], [25789, "[★★] DR 포함 Top Price 120 (10강, 118+)"]]);
  });
  it("상자 표: 등급 열 없음", () => {
    const t = parseProbTable(read("probability-25820.html"));
    expect(t.title).toBe("[DR, 26KB 11강 기회] 3스타 선수팩 맛집 찾기");
    expect(t.rows).toHaveLength(4);
    expect(t.rows[3]).toEqual({ grade: null, item: "[★] BP 카드 6억", count: 1, pct: 50 });
  });
  it("순위 표: rowspan 등급을 다음 줄에 이어 쓴다", () => {
    const t = parseProbTable(read("probability-25804.html"));
    expect(t.rows.map((r) => r.grade)).toEqual(Array(3).fill("SPT, WG, 26FSL, TK, 26HEROES, FAC, WS, CH, PTG, 25UCL, NO.7, 25DP, DCB"));
    expect(t.rows[0]).toMatchObject({ item: "개봉일 0~1시 사이 기준가 TOP 1", count: 1, pct: 0.0000010231292695 });
    expect(listNeed(t)).toMatchObject({ grade: 10, ga: 5, ovr: 106, n: 3, seasons: expect.arrayContaining(["NO.7", "26HEROES"]) });
  });
  it("이름 표: 시즌이 바뀌는 줄", () => {
    const t = parseProbTable(read("probability-25977.html"));
    expect(t.rows.map((r) => `${r.grade}|${r.item}`)).toEqual(["UC|크리스티아누 호날두 (11강)", "UC|크리스티아누 호날두 (10강)", "DR|티에리 앙리 (11강)"]);
  });
});

describe("데이터센터", () => {
  it("선수 목록: spid·이름·표시 OVR·강화별 가치", () => {
    const rows = parsePlayerList(read("PlayerList-dr-11.html"));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ spid: 881001625, name: "티에리 앙리", ovr: 146 });
    expect(rows[0].vals[1]).toBe(125_000_000);
    expect(rows[0].vals[11]).toBe(140_000_000_000);
    expect(rows[0].vals[13]).toBe(831_000_000_000);
  });
  it("시즌 번호와 확률표 시즌 이름 맞추기", () => {
    const s = parseSeasons(read("datacenter-seasons.html"));
    expect(s[seasonKey("DR")]).toBe(881);
    expect(s[seasonKey("26HEROES")]).toBe(858);
    expect(s[seasonKey("NO.7")]).toBe(839);
    expect(s[seasonKey("ICON TM")]).toBe(100);
  });
});

describe("TOP N 계산", () => {
  const row = (spid: number, ovr: number, vals: number[]) => ({ spid, name: String(spid), ovr, vals: [0, ...vals] });
  it("spec: 강화 범위와 1강 OVR", () => {
    expect(spec("SPT 포함 Top Price 1400 (5~10강, 106+)")).toEqual({ ga: 5, gb: 10, ovr: 106 });
    expect(spec("DR Top Price ALL (1~7강)")).toEqual({ ga: 1, gb: 7, ovr: 0 });
    expect(spec("DR, 26KB Top Price 80 (11강)")).toEqual({ ga: 11, gb: 11, ovr: 0 });
  });
  it("카드 × 강화를 합쳐 상위 N, 1강 OVR로 거른다", () => {
    // 2~3강 팩, 1강 OVR 100+. 표시 OVR은 3강 기준(누적 +2).
    const rows = [row(1, 110, [0, 50, 90]), row(2, 105, [0, 40, 80]), row(3, 101, [0, 70, 75])];
    expect(topValues(rows, { grade: 3, ga: 2, ovr: 100, n: 4 }, true)).toEqual({ vals: [90, 80, 50, 40], enough: true, short: 0 }); // 3번 카드는 1강 99
  });
  it("목록 바닥보다 높은 값이 N개 안 되면 더 받아야 한다", () => {
    const rows = [row(1, 110, [0, 0, 90]), row(2, 110, [0, 0, 80])];
    expect(topValues(rows, { grade: 3, ga: 2, ovr: 0, n: 3 }, false)).toMatchObject({ enough: false, short: 2 });
  });
  it("순위 확률 × 순위 값", () => {
    const t: ProbTable = { title: "x (3강)", rows: [{ grade: "DR", item: "기준가 TOP 1", count: 1, pct: 10 }, { grade: "DR", item: "기준가 TOP 2", count: 1, pct: 90 }] };
    expect(mean(rankDist(t, [100, 10]))).toBeCloseTo(19);
    expect(mean(rankDist(t, [100]))).toBeCloseTo(100); // 모자란 순위는 마지막 값
  });
  it("k개 합과 20등분 값", () => {
    const d = times([[0, 0.5], [10, 0.5]], 3);
    expect(mean(d)).toBeCloseTo(15);
    const s = summarize(fixed(7));
    expect(s.q).toEqual(Array(20).fill(7));
  });
});

describe("구성 따라가기", () => {
  const box = parseProbTable(read("probability-25820.html"));
  const tables: Record<number, ProbTable> = {
    1: box,
    2: { title: "[★★★] DR, 26KB, 26UP, UC Top Price 180 (11강, 118+)", rows: [{ grade: "DR", item: "기준가 TOP 1", count: 1, pct: 100 }] },
    3: { title: "[★★] DR 포함 Top Price 120 (10강, 118+)", rows: [{ grade: "DR", item: "기준가 TOP 1", count: 1, pct: 100 }] },
    4: { title: "[★★] DR 포함 Top Price 100 (8~9강, 118+)", rows: [{ grade: "DR", item: "기준가 TOP 1", count: 1, pct: 100 }] },
  };
  const ctx = (leaves: Record<number, number>): PackCtx => ({
    table: (sn) => tables[sn],
    snOf: (name) => Number(Object.entries(tables).find(([, t]) => t.title.replace(/^\[★+\] /, "") === name.replace(/^\[★+\] /, ""))?.[0] ?? NaN) || null,
    find: () => [],
    leaf: (sn) => (leaves[sn] === undefined ? undefined : { dist: fixed(leaves[sn]), low: false }),
  });
  it("맛집 상자 = 팩 셋과 BP 카드 6억 중 하나", () => {
    const v = packValue(1, ctx({ 2: 30e8, 3: 15e8, 4: 6e8 }));
    expect(v.missing).toEqual([]);
    expect(mean(v.dist!)).toBeCloseTo(0.0272 * 30e8 + 0.165 * 15e8 + 0.3078 * 6e8 + 0.5 * 6e8, -2);
  });
  it("선수 가치가 하나라도 없으면 값을 내지 않는다", () => {
    const v = packValue(1, ctx({ 2: 30e8, 3: 15e8 }));
    expect(v.dist).toBeNull();
    expect(v.missing[0]).toMatch(/선수 가치 없음/);
  });
});
