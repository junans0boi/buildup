import { describe, expect, it } from "vitest";
import type { Played } from "../record/stats";
import { clubRank, freeSort, recentForm } from "./club";

const g = (result: "승" | "무" | "패") => ({ me: { result } }) as Played;

describe("recentForm", () => {
  it("승무패를 세고 맨 앞부터 이어진 기록을 연승·연패로 준다", () => {
    expect(recentForm([g("패"), g("패"), g("승"), g("무")])).toEqual({ win: 1, draw: 1, lose: 2, strip: ["l", "l", "w", "d"], streak: { mark: "l", n: 2 } });
  });
  it("한 판짜리 흐름은 연속 기록이 아니다, 경기가 없으면 null", () => {
    expect(recentForm([g("승"), g("패")])?.streak).toBeNull();
    expect(recentForm([])).toBeNull();
  });
  it("20판까지만 본다", () => {
    expect(recentForm(Array.from({ length: 25 }, () => g("승")))).toMatchObject({ win: 20, streak: { n: 20 } });
  });
});

describe("clubRank", () => {
  const best = [{ matchType: 52, division: 2000, achievementDate: "" }, { matchType: 50, division: 900, achievementDate: "" }];
  it("랭커면 공식경기 순위, 감독모드는 역대 최고", () => {
    expect(clubRank({ ranked: true, data: { division: 800, rank: 3, points: 1 } }, best)).toEqual({ official: { division: 800, rank: 3 }, manager: { division: 2000, now: false } });
  });
  it("1만 위 밖 프로필이 감독모드 엠블럼이면 감독모드 지금 등급", () => {
    expect(clubRank({ ranked: false, profile: { division: 1100, manager: true } }, [])).toEqual({ official: null, manager: { division: 1100, now: true } });
    expect(clubRank({ ranked: false, profile: { division: 2300, manager: false } }, [])).toEqual({ official: { division: 2300, rank: null }, manager: null });
  });
  it("조회 실패면 공식경기는 모름", () => {
    expect(clubRank(null, best).official).toBeNull();
  });
});

describe("freeSort", () => {
  it("지운 자리부터 다시 채우고 다 차면 null", () => {
    expect(freeSort([0, 2], 3)).toBe(1);
    expect(freeSort([0, 1, 2], 3)).toBeNull();
  });
});
