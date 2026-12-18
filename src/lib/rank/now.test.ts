import { describe, expect, it } from "vitest";
import { nowDivision } from "./now";
import type { RankResult } from "./rank";

const ranked = (division: number | null) => ({ ok: true, ranked: true, data: { division } }) as unknown as RankResult;

describe("nowDivision", () => {
  it("랭커는 공식경기 등급", () => expect(nowDivision(ranked(800))).toEqual({ division: 800, matchType: 50 }));
  it("1만 위 밖 감독모드 프로필은 52", () =>
    expect(nowDivision({ ok: true, ranked: false, profile: { division: 1100, manager: true } } as RankResult)).toEqual({ division: 1100, matchType: 52 }));
  it("모르면 null", () => {
    expect(nowDivision(null)).toBeNull();
    expect(nowDivision(ranked(null))).toBeNull();
    expect(nowDivision({ ok: true, ranked: false })).toBeNull();
    expect(nowDivision({ ok: false, reason: "", wait: true })).toBeNull();
  });
});
