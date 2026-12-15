import { describe, expect, it } from "vitest";
import type { PlayerLine, Shot, Side } from "../nexon/record";
import type { RankerStats } from "../nexon/ranker";
import { pickSides, type Played } from "../record/stats";
import { diagnose, formationOf, formationRecord, gamesToTarget, groupBy, rankerKey, rankerMetrics, teamMetrics, weaknessText, type Metric } from "./diagnose";

const HALF2 = 2 ** 24;
const goalAt = (min: number): Shot => ({ time: min >= 45 ? HALF2 + (min - 45) * 60 : min * 60, x: 0.9, y: 0.5, type: 1, result: 3, assist: false, inPenalty: true });
const pass = (t: number, s: number) => ({ try: t, success: s });
const side = (ouid: string, o: Omit<Partial<Side>, "shots"> & { goalMinutes?: number[]; out?: number; shots?: number; eff?: number; passes?: [number, number]; through?: [number, number]; tackle?: [number, number] } = {}): Side => {
  const goals = o.goalMinutes ?? [];
  const out = o.out ?? 0;
  const [pt, ps] = o.passes ?? [100, 80];
  const [tt, ts] = o.through ?? [10, 5];
  const [kt, ks] = o.tackle ?? [10, 5];
  return {
    ouid,
    nickname: ouid,
    result: o.result ?? "승",
    endType: o.endType ?? 0,
    possession: 50,
    rating: 6,
    controller: o.controller ?? "gamepad",
    goals: goals.length,
    shoot: { total: o.shots ?? 10, effective: o.eff ?? 5, inPenalty: 8, goalInPenalty: goals.length - out, outPenalty: 2, goalOutPenalty: out, heading: 0, goalHeading: 0 },
    shots: goals.map(goalAt),
    pass: { total: pass(pt, ps), short: pass(0, 0), long: pass(0, 0), through: pass(tt, ts), lobbedThrough: pass(0, 0), drivenGround: pass(0, 0), bouncingLob: pass(0, 0) },
    defence: { blockTry: 0, blockSuccess: 0, tackleTry: kt, tackleSuccess: ks },
    players: o.players ?? [],
  };
};
const play = (me: Side, opp: Side, type = 50): Played => pickSides({ id: Math.random().toString(), date: "2026-12-05T18:14:13", type, sides: [me, opp] }, "me")!;
const rep = (n: number, f: () => Played) => Array.from({ length: n }, f);
const get = (ms: Metric[], key: string) => ms.find((m) => m.key === key);

describe("teamMetrics", () => {
  // 5경기, 나는 매 경기 1골(20분), 상대는 매 경기 2골(80분, 박스 밖 1골)
  const list = rep(5, () => play(side("me", { goalMinutes: [20], through: [10, 3] }), side("op", { goalMinutes: [10, 80], out: 1 })));
  const ms = teamMetrics(list);

  it("슛 대비 골 비율: 나 5/50, 상대 10/50", () => {
    expect(get(ms, "finishing")).toMatchObject({ me: 10, base: 20, sample: 50 });
    expect(get(ms, "finishing")!.gap).toBeCloseTo(-0.5);
  });
  it("막판 실점 비율은 낮을수록 좋다. 기준은 내가 막판에 넣은 비율", () => {
    // 내가 막판에 넣은 골이 0이라 기준이 0 → 비교하지 않는다
    expect(get(ms, "lateConceded")).toBeUndefined();
  });
  it("박스 밖 실점 비율: 먹은 10골 중 5골, 기준(내 골 중 박스 밖) 0 → 비교 안 함", () => {
    expect(get(ms, "outsideConceded")).toBeUndefined();
  });
  it("스루 패스 30% vs 50% → 약점", () => {
    expect(get(ms, "throughRate")).toMatchObject({ me: 30, base: 50 });
  });
  it("몰수 경기는 뺀다", () => {
    const withForfeit = [...list, play(side("me", { goalMinutes: [1, 2, 3, 4, 5, 6] }), side("op", { endType: 2 }))];
    expect(get(teamMetrics(withForfeit), "finishing")).toMatchObject({ me: 10, sample: 50 });
  });
  it("표본이 적으면 판단하지 않는다(슛 10개 미만)", () => {
    expect(get(teamMetrics([play(side("me", { shots: 5 }), side("op"))]), "finishing")).toBeUndefined();
  });

  it("막판 실점: 먹은 10골 중 5골이 75분 뒤, 내 골은 10골 중 2골 → 낮을수록 좋아 gap 음수", () => {
    const l = rep(5, () => play(side("me", { goalMinutes: [10, 80] }), side("op", { goalMinutes: [30, 85] })));
    // 내 골: 5경기 × [10, 80] → 10골 중 5골 막판(50%). 상대도 50%. 다르게 만들려면 한 경기 바꾼다.
    l.push(play(side("me", { goalMinutes: [10] }), side("op", { goalMinutes: [88, 89] })));
    const m = get(teamMetrics(l), "lateConceded")!;
    expect(m.me).toBeCloseTo(58.3); // 7/12
    expect(m.base).toBeCloseTo(45.5); // 5/11
    expect(m.gap).toBeLessThan(0);
  });
});

describe("diagnose", () => {
  const m = (key: string, gap: number) => ({ key, gap }) as unknown as Metric;
  it("나쁜 순서로 약점 3개. 10% 안쪽 차이는 mild, 장점은 10% 넘게 좋은 것만", () => {
    const r = diagnose([m("a", -0.05), m("b", -0.5), m("c", -0.2), m("d", -0.3), m("e", -0.11), m("f", 0.4), m("g", 0.09)]);
    expect(r.weak.map((x) => [x.key, x.mild])).toEqual([["b", false], ["d", false], ["c", false]]);
    expect(r.strong.map((x) => x.key)).toEqual(["f"]);
  });
  it("뚜렷한 약점이 3개보다 적으면 조금 나쁜 것으로 채운다. 나쁜 것이 없으면 채우지 않는다", () => {
    expect(diagnose([m("a", -0.05), m("b", -0.5), m("g", 0.09)]).weak.map((x) => [x.key, x.mild])).toEqual([["b", false], ["a", true]]);
    expect(diagnose([m("g", 0.09)]).weak).toEqual([]);
  });
});

describe("weaknessText", () => {
  it("숫자와 표본을 함께 쓴다", () => {
    const list = rep(5, () => play(side("me", { goalMinutes: [20], through: [10, 3] }), side("op", { goalMinutes: [10, 80], out: 1 })));
    const t = weaknessText(get(teamMetrics(list), "throughRate")!);
    expect(t.evidence).toBe("스루 패스 성공률은 30%예요. 같은 경기 상대들은 50%예요. (표본: 스루 패스 시도 50)");
    expect(t.tip.length).toBeGreaterThan(0);
  });
});

describe("rankerMetrics", () => {
  const pl = (spId: number, shoot: number, eff: number, position = 25): PlayerLine => ({ spId, position, grade: 5, rating: 7, goal: 0, assist: 0, shoot, effectiveShoot: eff, dribbleTry: 10, dribbleSuccess: 5 });
  const rk = (shoot: number, eff: number): RankerStats => ({ shoot, effectiveShoot: eff, assist: 0, goal: 0, dribble: 0, dribbleTry: 10, dribbleSuccess: 8, passTry: 0, passSuccess: 0, block: 0, tackle: 0 });
  const ranker = new Map([[rankerKey(1, 25), rk(3, 2)]]);
  // 경기마다 선수 1(랭커 기록 있음)·2(없음)·교체(28)
  const list = rep(20, () => play(side("me", { players: [pl(1, 2, 1), pl(2, 5, 5), pl(1, 9, 9, 28)] }), side("op")));

  it("랭커 기록이 있는 출전만 세고 교체는 뺀다", () => {
    const r = rankerMetrics(list, ranker);
    expect(r).toMatchObject({ covered: 20, appearances: 40 });
    expect(get(r.metrics, "rankerShots")).toMatchObject({ me: 20, base: 30 }); // 10명 출전당
    expect(get(r.metrics, "rankerOnTarget")).toMatchObject({ me: 50, base: 66.7 });
    expect(get(r.metrics, "rankerDribble")).toMatchObject({ me: 50, base: 80 });
  });
  it("출전이 20번보다 적으면 비교하지 않는다", () => {
    expect(rankerMetrics(list.slice(0, 19), ranker).metrics).toEqual([]);
  });
});

describe("groupBy", () => {
  it("상대 컨트롤러별 승무패와 승률", () => {
    const list = [
      play(side("me", { result: "승" }), side("op", { controller: "keyboard" })),
      play(side("me", { result: "패" }), side("op", { controller: "keyboard" })),
      play(side("me", { result: "승" }), side("op", { controller: "gamepad" })),
    ];
    expect(groupBy(list, (p) => p.opp.controller)).toMatchObject([
      { key: "keyboard", total: 2, win: 1, lose: 1, winRate: 50 },
      { key: "gamepad", total: 1, win: 1, winRate: 100 },
    ]);
  });
});

describe("gamesToTarget", () => {
  it("11승/20판, 목표 65%, 예상 75% → 20판", () => {
    // (11 + 0.75n) / (20 + n) >= 0.65 → n >= 20
    expect(gamesToTarget(11, 20, 65, 75)).toMatchObject({ n: 20, wins: 15 });
  });
  it("올림하고, 딱 나누어떨어지면 그 판 수", () => {
    // (5 + n) / (10 + n) >= 0.6 → n >= 2.5 → 3
    expect(gamesToTarget(5, 10, 60, 100)).toMatchObject({ n: 3 });
    // (0 + 0.5n)/(10+n) >= 0.25 → n >= 10
    expect(gamesToTarget(0, 10, 25, 50)).toMatchObject({ n: 10 });
  });
  it("이미 닿았으면 done", () => {
    expect(gamesToTarget(7, 10, 60, 50)).toEqual({ done: true, now: 70 });
  });
  it("예상 승률이 목표 이하면 닿을 수 없다", () => {
    expect(gamesToTarget(5, 10, 60, 60)).toHaveProperty("err");
  });
  it("잘못된 입력", () => {
    expect(gamesToTarget(11, 10, 60, 70)).toHaveProperty("err");
    expect(gamesToTarget(1, 0, 60, 70)).toHaveProperty("err");
    expect(gamesToTarget(1, 2, 100, 100)).toHaveProperty("err");
    expect(gamesToTarget(NaN, 2, 50, 70)).toHaveProperty("err");
  });
});

describe("formationOf", () => {
  const ps = (...pos: number[]) => pos.map((position) => ({ position }));
  it("수비·수미·미드·공미·공격 인원을 0을 빼고 잇는다", () => {
    // GK, LB LCB RCB RB, LDM RDM, LAM CAM RAM, ST, 교체(28)
    expect(formationOf(ps(0, 7, 6, 4, 3, 11, 9, 19, 18, 17, 25, 28))).toBe("4-2-3-1");
    // GK, 4백, LM LCM RCM RM, LS RS
    expect(formationOf(ps(0, 7, 6, 4, 3, 16, 15, 13, 12, 26, 24))).toBe("4-4-2");
  });
  it("필드 선수가 10명이 아니면 null", () => {
    expect(formationOf([])).toBeNull();
    expect(formationOf(ps(0, 7, 6, 4))).toBeNull();
  });
});

describe("formationRecord", () => {
  const pl = (...pos: number[]) => pos.map((position) => ({ position })) as Side["players"];
  const g = (result: Side["result"], players: Side["players"]) => ({ me: { result, players } }) as unknown as Played;
  const f4231 = pl(0, 7, 6, 4, 3, 11, 9, 19, 18, 17, 25);
  const f442 = pl(0, 7, 6, 4, 3, 16, 15, 13, 12, 26, 24);
  it("포메이션별로 승무패와 승률을 세고, 판 많은 순, 모르는 포메이션은 뺀다", () => {
    expect(formationRecord([g("승", f4231), g("패", f4231), g("무", f4231), g("승", f442), g("승", [])])).toEqual([
      { name: "4-2-3-1", games: 3, win: 1, draw: 1, lose: 1, winRate: 33 },
      { name: "4-4-2", games: 1, win: 1, draw: 0, lose: 0, winRate: 100 },
    ]);
  });
});
