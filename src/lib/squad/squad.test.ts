import { describe, expect, it } from "vitest";
import { parseFormation, parseSpids } from "../community/rules";
import { communityHref, FORMATIONS, nexonPositions, parseSquad, readSquadCookie, squadCookie, squadHref, withFormation, withSlot } from "./squad";

describe("FORMATIONS", () => {
  it.each(Object.keys(FORMATIONS))("%s는 11자리, GK 1명, 커뮤니티 형식에 맞는다", (f) => {
    expect(FORMATIONS[f]).toHaveLength(11);
    expect(FORMATIONS[f].filter((s) => s.pos === "GK")).toHaveLength(1);
    expect(parseFormation(f)).toEqual({ ok: true, value: f });
  });
  it.each(Object.keys(FORMATIONS))("%s 이름은 전적 추정(formationOf)의 줄 구분과 같다", (f) => {
    const line = (p: string) => (["ST", "CF", "LF", "RF", "LW", "RW"].includes(p) ? 4 : p === "CAM" ? 3 : ["LM", "CM", "RM"].includes(p) ? 2 : p === "CDM" ? 1 : 0);
    const n = [0, 0, 0, 0, 0];
    for (const s of FORMATIONS[f]) if (s.pos !== "GK") n[line(s.pos)]++;
    // 4-2-3-1은 넥슨 화면 이름(LW·RW 자리)이라 예외. 추정 4-2-3-1(LAM·CAM·RAM)도 squadLink가 남은 자리에 채운다.
    if (f !== "4-2-3-1") expect(n.filter((x) => x > 0).join("-")).toBe(f);
  });
});

describe("parseSquad / squadHref", () => {
  it("케인 8강 ST", () => {
    const sq = parseSquad({ p: "866202126.8" });
    expect(sq.formation).toBe("4-2-3-1");
    expect(sq.players[0]).toEqual({ spid: 866202126, lv: 8 });
    expect(sq.players.slice(1).every((x) => x === null)).toBe(true);
    expect(squadHref(sq)).toBe("/squad?p=866202126.8");
  });
  it("틀린 값은 버린다", () => {
    expect(parseSquad({ f: "toString" }).formation).toBe("4-2-3-1");
    const sq = parseSquad({ f: "9-9-9", p: "abc,123,866202126.99,866202126" });
    expect(sq.formation).toBe("4-2-3-1");
    expect(sq.players.slice(0, 4)).toEqual([null, null, { spid: 866202126, lv: 1 }, { spid: 866202126, lv: 1 }]);
  });
  it("자리 수보다 많으면 자른다", () => {
    expect(parseSquad({ p: Array(20).fill("101000001").join(",") }).players).toHaveLength(11);
  });
  it("빈 자리는 쉼표로 남기고 끝 쉼표는 지운다, s·q도 붙인다", () => {
    const sq = withSlot(parseSquad({}), 2, { spid: 101000001, lv: 1 });
    expect(squadHref(sq, { s: 2, q: "케인" })).toBe("/squad?p=%2C%2C101000001&s=2&q=%EC%BC%80%EC%9D%B8");
    expect(parseSquad({ p: ",,101000001" }).players[2]).toEqual({ spid: 101000001, lv: 1 });
  });
  it("포메이션을 바꿔도 자리 번호대로 남는다", () => {
    const sq = withFormation(parseSquad({ p: "866202126.5" }), "3-4-3");
    expect(squadHref(sq)).toBe("/squad?f=3-4-3&p=866202126.5");
  });
});

describe("communityHref", () => {
  it("커뮤니티 글쓰기의 f·spids 형식", () => {
    const href = communityHref(parseSquad({ p: "866202126.8,,101000001" }))!;
    const u = new URL(href, "http://x");
    expect(u.pathname).toBe("/community/new");
    expect(parseFormation(u.searchParams.get("f"))).toEqual({ ok: true, value: "4-2-3-1" });
    expect(parseSpids(u.searchParams.get("spids"))).toEqual({ ok: true, value: [866202126, 101000001] });
  });
  it("선수가 없으면 null", () => {
    expect(communityHref(parseSquad({}))).toBeNull();
  });
});

describe("nexonPositions", () => {
  it("좌우 구분 포지션을 묶는다", () => {
    expect(nexonPositions("CB")).toEqual(["CB", "LCB", "RCB"]);
    expect(nexonPositions("LW")).toEqual(["LW"]);
  });
});

describe("squadCookie / readSquadCookie", () => {
  it("포메이션·선발·후보 spid를 되읽는다", () => {
    const sq = withSlot(parseSquad({ f: "4-4-2" }), 3, { spid: 866202126, lv: 8 });
    const v = squadCookie(sq, [null, { spid: 101000001, lv: 5 }]);
    expect(readSquadCookie(v)).toEqual({ squad: sq, bench: [101000001] });
    // 서버가 받는 값이 한 번 더 풀려 있어도 같다
    expect(readSquadCookie(decodeURIComponent(v))).toEqual({ squad: sq, bench: [101000001] });
  });
  it("없거나 틀린 값", () => {
    expect(readSquadCookie(undefined)).toBeNull();
    expect(readSquadCookie("b=abc,1")).toEqual({ squad: parseSquad({}), bench: [] });
  });
});
