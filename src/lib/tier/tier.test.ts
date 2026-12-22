import { describe, expect, it } from "vitest";
import { DEFAULT_LV, groupOf, lvOf, ovrAt, rankRows, rate, teamColorId, tierOfRank } from "./tier";

const row = (id: string, matchCount: number, goal: number, tackle = 0) => ({ id, matchCount, stats: { goal, assist: 0, tackle, block: 0 } });

describe("티어 계산(비공식 기준)", () => {
  it("포지션 번호를 묶음으로 나눈다", () => {
    expect([0, 5, 14, 25, 28].map(groupOf)).toEqual(["gk", "df", "mf", "fw", null]);
  });
  it("순위가 위 10% 안이면 S, 40% 안이면 A, 그 아래 B", () => {
    expect(Array.from({ length: 10 }, (_, i) => tierOfRank(i, 10)).join("")).toBe("SAAABBBBBB");
    expect(tierOfRank(0, 3)).toBe("A"); // 3명뿐이면 1위도 위 33%라 S가 없다
  });
  it("묶음별 점수로 세우고, 20경기를 못 채운 줄은 티어 없이 뒤로 보낸다", () => {
    const rows = [row("a", 20, 0.2), row("b", 3, 2), row("c", 20, 1.0), ...Array.from({ length: 8 }, (_, i) => row(`x${i}`, 20, 0.1))];
    const r = rankRows(rows, "fw");
    expect(r.slice(0, 2).map((x) => [x.id, x.tier, x.score])).toEqual([["c", "S", 1.0], ["a", "A", 0.2]]);
    expect(r.at(-1)).toMatchObject({ id: "b", tier: null, few: true });
  });
  it("수비수는 태클+차단으로 세운다", () => {
    expect(rankRows([row("a", 20, 1, 0.5), row("b", 20, 0, 2)], "df").map((x) => x.id)).toEqual(["b", "a"]);
  });
  it("골키퍼는 점수 기준이 없어 티어를 매기지 않는다", () => {
    expect(rankRows([row("a", 20, 0)], "gk")[0]).toMatchObject({ score: null, tier: null });
  });
  it("성공률은 시도가 0이면 null", () => {
    expect(rate(7, 10)).toBe(70);
    expect(rate(0, 0)).toBeNull();
  });
  it("팀컬러 id는 양의 정수 문자열만 받는다", () => {
    expect([teamColorId("2006"), teamColorId("0"), teamColorId("-1"), teamColorId("1e3"), teamColorId(["1"]), teamColorId(undefined)]).toEqual([2006, null, null, null, null, null]);
  });
  it("좌우 구분 포지션은 데이터센터 OVR 키로 바꿔 찾는다", () => {
    const o = { ST: 120, CB: 110, LW: 118 };
    expect([ovrAt(o, "RS"), ovrAt(o, "LCB"), ovrAt(o, "LW"), ovrAt(o, "CAM"), ovrAt(null, "ST")]).toEqual([120, 110, 118, null, null]);
  });
  it("강화를 고르면 OVR에 누적 보정을 더하고, 모르는 강화는 기본값", () => {
    expect([ovrAt({ ST: 120 }, "RS", 5), ovrAt({ ST: 120 }, "ST", 8), ovrAt(null, "ST", 8)]).toEqual([126, 135, null]);
    expect([lvOf("10"), lvOf("1"), lvOf(undefined), lvOf("abc")]).toEqual([10, DEFAULT_LV, DEFAULT_LV, DEFAULT_LV]);
  });
});
