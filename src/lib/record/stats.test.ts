import { describe, expect, it } from "vitest";
import type { MatchDetail, Shot, Side } from "../nexon/record";
import { formatMatchDate, goalMinute, goalTypes, pickSides, playerStats, shotTypeLabel, shotTypeShare, summarize, summarizeShots, timelineEnd } from "./stats";

const shot = (type: number, result: number): Shot => ({ time: 0, x: 0.9, y: 0.5, type, result, assist: false, inPenalty: true });
const side = (ouid: string, result: Side["result"], goals: number, endType = 0, shots: Shot[] = []): Side => ({
  ouid,
  nickname: ouid,
  result,
  endType,
  possession: 50,
  rating: 6,
  controller: "pad",
  goals,
  shoot: { total: 4, effective: 2, inPenalty: 3, goalInPenalty: 1, outPenalty: 1, goalOutPenalty: 0, heading: 1, goalHeading: 1 },
  shots,
  pass: { total: { try: 0, success: 0 }, short: { try: 0, success: 0 }, long: { try: 0, success: 0 }, through: { try: 0, success: 0 }, lobbedThrough: { try: 0, success: 0 }, drivenGround: { try: 0, success: 0 }, bouncingLob: { try: 0, success: 0 } },
  defence: { blockTry: 0, blockSuccess: 0, tackleTry: 0, tackleSuccess: 0 },
  players: [],
});
const game = (a: Side, b: Side): MatchDetail => ({ id: "x", date: "2026-12-05T18:14:13", type: 50, sides: [a, b] });

describe("goalMinute", () => {
  it("전반은 초를 분으로, 후반은 2^24를 빼고 45분을 더한다", () => {
    expect(goalMinute(1547)).toBe(25);
    expect(goalMinute(2 ** 24 + 564)).toBe(54);
  });
  it("연장 전반·후반·승부차기는 2^24 x 2·3·4를 빼고 90·105·120분을 더한다 (넥슨 문서)", () => {
    expect(goalMinute(2 ** 24 * 2 + 300)).toBe(95);
    expect(goalMinute(2 ** 24 * 3 + 120)).toBe(107);
    expect(goalMinute(2 ** 24 * 4)).toBe(120);
  });
});

describe("summarize", () => {
  const list = [
    game(side("me", "승", 3, 0, [shot(1, 3), shot(3, 3), shot(1, 2)]), side("op", "패", 1)),
    game(side("me", "무", 1), side("op", "무", 1)),
    game(side("me", "승", 3, 0), side("op", "패", 0, 2)), // 상대 몰수패: 평균에서 뺀다
  ].map((m) => pickSides(m, "me")!);

  it("승무패, 승률, 평균 골(몰수 제외)", () => {
    expect(summarize(list)).toMatchObject({ total: 3, win: 2, draw: 1, lose: 0, winRate: 67, avgFor: 2, avgAgainst: 1, realCount: 2 });
  });
  it("득점 유형은 골이 된 슛만 센다", () => {
    const s = summarizeShots(list);
    expect(goalTypes(s.shots)).toEqual([
      { label: "일반", count: 1 },
      { label: "헤더", count: 1 },
    ]);
    expect(s.total).toBe(8);
    expect(s.headerGoals).toBe(2);
  });
  it("내 ouid가 없으면 null, 빈 목록도 터지지 않는다", () => {
    expect(pickSides(game(side("a", "승", 1), side("b", "패", 0)), "zzz")).toBeNull();
    expect(summarize([])).toMatchObject({ total: 0, winRate: null, avgFor: null });
  });
});

it("날짜 표시", () => {
  expect(formatMatchDate("2026-12-05T09:14:13")).toBe("12월 5일 18:14");
  expect(formatMatchDate("2026-12-20T23:54:07")).toBe("12월 21일 08:54"); // UTC → 한국 시각, 날짜 넘김
});

describe("shotTypeLabel", () => {
  it("넥슨 문서의 슛 종류 이름을 쓴다", () => {
    expect([1, 4, 8, 9, 12].map(shotTypeLabel)).toEqual(["일반", "로빙 슛", "프리킥", "페널티킥", "파워 샷"]);
    expect(shotTypeLabel(99)).toBe("그 밖의 슛");
  });
});

describe("timelineEnd", () => {
  it("연장 골이 있으면 120분까지", () => {
    expect(timelineEnd([10, 89])).toBe(90);
    expect(timelineEnd([10, 95])).toBe(120);
    expect(timelineEnd([])).toBe(90);
  });
});

describe("playerStats", () => {
  const pl = (spId: number, position: number, rating: number, goal = 0, assist = 0, shoot = 0, effectiveShoot = 0) => ({ spId, position, grade: 5, rating, goal, assist, shoot, effectiveShoot, dribbleTry: 0, dribbleSuccess: 0 });
  const g = (result: Side["result"], players: ReturnType<typeof pl>[], endType = 0) => pickSides(game({ ...side("me", result, 0, endType), players }, side("op", "패", 0)), "me")!;
  const rows = playerStats([
    g("승", [pl(1, 25, 8, 2, 0, 4, 3), pl(2, 28, 0), pl(3, 28, 6.5, 0, 1)]), // 2번은 교체로 안 들어옴
    g("패", [pl(1, 25, 6, 0, 1, 2, 1), pl(2, 20, 7)]),
    g("승", [pl(1, 25, 9, 5)], 1), // 몰수승은 뺀다
  ]);
  it("출전·승률·골·도움·평균 평점·슛을 모은다", () => {
    expect(rows[0]).toEqual({ spId: 1, position: 25, apps: 2, win: 1, draw: 0, lose: 1, winRate: 50, goals: 2, assists: 1, rating: 7, shots: 6, effective: 4 });
  });
  it("교체로 안 들어온 경기는 출전이 아니고, 교체로 들어오면 센다", () => {
    expect(rows.find((r) => r.spId === 2)).toMatchObject({ apps: 1, position: 20, win: 0 });
    expect(rows.find((r) => r.spId === 3)).toMatchObject({ apps: 1, position: 28, assists: 1, winRate: 100 });
  });
  it("출전 많은 순, 같으면 평점 순", () => {
    expect(rows.map((r) => r.spId)).toEqual([1, 2, 3]);
  });
});

describe("shotTypeShare", () => {
  it("종류별 시도·유효(골 포함)·골과 비중·성공률, 시도 많은 순", () => {
    const r = shotTypeShare([shot(2, 3), shot(2, 1), shot(2, 2), shot(3, 3)]);
    expect(r).toEqual([
      { label: "감아차기", tries: 3, on: 2, goals: 1, share: 75, rate: 33.3 },
      { label: "헤더", tries: 1, on: 1, goals: 1, share: 25, rate: 100 },
    ]);
  });
});
