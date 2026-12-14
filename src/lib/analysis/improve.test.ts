import { describe, expect, it } from "vitest";
import type { PlayerLine, Side } from "../nexon/record";
import type { RankerStats } from "../nexon/ranker";
import type { Played } from "../record/stats";
import { rankerKey, type RankerMap } from "./diagnose";
import { alternatives, candidatesFor, closestGrade, lineOf, mainTeamColor, MAX_PROBES, pickReplacements, playerChecks, reasonText, type ColorMap, type RankerRow } from "./improve";

const pl = (spId: number, position: number, o: Partial<PlayerLine> = {}): PlayerLine => ({ spId, position, grade: 5, rating: 7, goal: 1, assist: 0, shoot: 4, effectiveShoot: 2, dribbleTry: 5, dribbleSuccess: 4, passTry: 30, passSuccess: 25, tackle: 1, ...o });
const side = (players: PlayerLine[], endType = 0) => ({ ouid: "me", nickname: "me", result: "승", endType, players }) as unknown as Side;
let day = 0;
const game = (players: PlayerLine[], endType = 0): Played => ({ match: { id: String(++day), date: `2026-12-${String(day).padStart(2, "0")}T10:00:00`, type: 50, sides: [] }, me: side(players, endType), opp: side([]) });
// GK 0, 수비 1·3·5·7, 미드 10·14·18, 공격 21·25·27
const XI = (o: Record<number, Partial<PlayerLine>> = {}) => [0, 1, 3, 5, 7, 10, 14, 18, 21, 25, 27].map((pos) => pl(100 + pos, pos, o[pos]));
const rk = (o: Partial<RankerStats> = {}): RankerStats => ({ shoot: 4, effectiveShoot: 2, assist: 0, goal: 1, dribble: 0, dribbleTry: 5, dribbleSuccess: 4, passTry: 30, passSuccess: 25, block: 0, tackle: 1, ...o });

describe("lineOf", () => {
  it("포지션 번호를 줄로", () => {
    expect([0, 3, 10, 19, 20, 27, 28].map(lineOf)).toEqual([null, "수비", "미드", "미드", "공격", "공격", null]);
  });
});

describe("playerChecks", () => {
  it("랭커 기록이 없으면 팀 같은 줄 평균과 비교하고, 가장 밀리는 지표로 교체 순위를 정한다", () => {
    // ST(25) 패스 성공률 15/30=50%, 다른 공격수는 25/30=83.3%
    const list = Array.from({ length: 6 }, () => game(XI({ 25: { passSuccess: 15 } })));
    const checks = playerChecks(list, new Map());
    expect(checks).toHaveLength(10); // GK 빠짐
    const st = checks.find((c) => c.spId === 125)!;
    expect(st.worst).toMatchObject({ key: "passRate", me: 50, base: 83.3, basis: "공격", games: 6, sample: 180 });
    const { replace, held } = pickReplacements(checks);
    expect(replace.map((c) => c.spId)).toEqual([125]);
    expect(held).toEqual([]);
    expect(reasonText("케인", st.worst!)).toBe("케인의 패스 성공률 50%로 우리 팀 공격 평균 83.3%보다 낮아요(6경기, 패스 시도 180번).");
  });

  it("랭커 기록이 충분하면 같은 카드·포지션 랭커와 비교한다. 평점은 늘 팀 같은 줄", () => {
    const list = Array.from({ length: 5 }, () => game(XI({ 25: { dribbleSuccess: 2 } })));
    const ranker: RankerMap = new Map([[rankerKey(125, 25), rk({ dribbleSuccess: 5, dribbleTry: 5 })]]);
    const st = playerChecks(list, ranker).find((c) => c.spId === 125)!;
    expect(st.rankerGames).toBe(5);
    expect(st.metrics.find((m) => m.key === "dribbleRate")).toMatchObject({ basis: "랭커", me: 40, base: 100 });
    expect(st.metrics.find((m) => m.key === "rating")).toMatchObject({ basis: "공격" });
    expect(reasonText("케인", st.worst!)).toContain("같은 카드·포지션 랭커 평균 100%");
  });

  it("출전이 적으면 판단 보류, 몰수 경기는 세지 않는다", () => {
    const list = [...Array.from({ length: 4 }, () => game(XI())), ...Array.from({ length: 3 }, () => game(XI(), 2))];
    const checks = playerChecks(list, new Map());
    expect(checks.every((c) => c.held && c.worst === null && c.games === 4)).toBe(true);
    expect(pickReplacements(checks).held).toHaveLength(10);
  });

  it("옛 캐시처럼 패스·태클이 없는 출전은 그 지표에서만 빠진다", () => {
    const old = XI().map((x) => ({ ...x, passTry: undefined, passSuccess: undefined, tackle: undefined }));
    const list = Array.from({ length: 5 }, () => game(old));
    const st = playerChecks(list, new Map()).find((c) => c.spId === 125)!;
    expect(st.metrics.map((m) => m.key).sort()).toEqual(["dribbleRate", "finishing", "rating"]);
  });

  it("차이가 GAP보다 작으면 교체 후보에 올리지 않는다", () => {
    const list = Array.from({ length: 5 }, () => game(XI({ 25: { passSuccess: 24 } })));
    expect(pickReplacements(playerChecks(list, new Map())).replace).toEqual([]);
  });
});

describe("candidatesFor", () => {
  const list = Array.from({ length: 6 }, () => game(XI({ 25: { passSuccess: 15 } })));
  const st = playerChecks(list, new Map()).find((c) => c.spId === 125)!;
  const row = (spid: number, passSuccess: number, o: Partial<RankerRow> = {}): RankerRow => ({ spid, position: 25, matchCount: 20, stats: rk({ passSuccess }), ...o });

  it("같은 포지션·20경기 채운 카드 중 약한 지표가 내 값보다 높은 순으로 3명, 선발에 있는 카드는 뺀다", () => {
    const rows = [row(1, 20), row(2, 29), row(3, 27), row(4, 28), row(5, 30, { position: 21 }), row(6, 30, { matchCount: 12 }), row(121, 30), row(7, 10)];
    const r = candidatesFor(st, rows, XI().map((x) => x.spId));
    expect(r.by).toMatchObject({ label: "패스 성공률", me: 50 });
    expect(r.list.map((c) => [c.spid, c.value])).toEqual([[2, 96.7], [4, 93.3], [3, 90]]);
  });
});

describe("alternatives", () => {
  it("다른 자리에서 평점이 더 좋았으면 포지션 이동, 강화·포메이션 요령을 붙인다", () => {
    const list = [
      ...Array.from({ length: 5 }, () => game(XI({ 25: { passSuccess: 15, rating: 6 } }))),
      // 같은 카드가 RW(23)에서 3경기
      ...Array.from({ length: 3 }, () => game(XI({ 25: { rating: 6 } }).map((x) => (x.spId === 125 ? { ...x, position: 23, rating: 8 } : x)))),
    ];
    // 마지막 경기 자리가 23이 되지 않게 ST 경기를 가장 최근으로
    list.push(game(XI({ 25: { passSuccess: 15, rating: 6 } })));
    const st = playerChecks(list, new Map()).find((c) => c.spId === 125)!;
    const names: Record<number, string> = { 23: "RW", 25: "ST" };
    const alt = alternatives(st, (p) => names[p] ?? String(p));
    expect(alt[0]).toBe("포지션 이동: RW 자리에서는 평점 8점(3경기)이었어요. 지금 자리(ST)는 6점(6경기)이에요. 그 자리로 옮겨 보세요.");
    expect(alt.some((a) => a.startsWith("강화: 지금 5강"))).toBe(true);
    expect(alt.some((a) => a.startsWith("포메이션:"))).toBe(true);
  });
});

describe("팀컬러", () => {
  const tc = (id: number, name = `팀${id}`, kind: "belong" | "relation" = "belong") => ({ id, name, kind });
  const list = Array.from({ length: 6 }, () => game(XI({ 25: { passSuccess: 15 } })));
  const st = playerChecks(list, new Map()).find((c) => c.spId === 125)!;
  const lineup = XI().map((x) => x.spId);
  const row = (spid: number, passSuccess: number): RankerRow => ({ spid, position: 25, matchCount: 20, stats: rk({ passSuccess }) });

  it("가장 많이 겹치는 소속 팀컬러, 2명 미만이면 없음, 관계 팀컬러는 세지 않는다", () => {
    const colors: ColorMap = new Map([[101, [tc(1), tc(9, "콤비", "relation")]], [103, [tc(1), tc(9, "콤비", "relation")]], [125, [tc(1), tc(2)]], [110, [tc(2)]]]);
    expect(mainTeamColor(lineup, colors)).toEqual({ id: 1, name: "팀1", count: 3 });
    expect(mainTeamColor(lineup, new Map([[101, [tc(1)]]]))).toBeNull();
  });

  it("주 팀컬러를 지키는 후보를 먼저, 깨는 후보는 표시하고 뒤로", () => {
    const colors: ColorMap = new Map([[101, [tc(1)]], [103, [tc(1)]], [125, [tc(1)]], [2, [tc(5)]], [3, [tc(1)]]]);
    const r = candidatesFor(st, [row(2, 29), row(3, 27), row(4, 28)], lineup, colors);
    expect(r.color?.id).toBe(1);
    expect(r.list.map((c) => [c.spid, c.keepsColor])).toEqual([[3, true], [4, null], [2, false]]);
  });
});

describe("closestGrade", () => {
  // 1강 1억, 강화마다 두 배라고 보자
  const priceAt = (g: number) => 1e8 * 2 ** (g - 1);
  const run = (target: number, start: number, prices = priceAt) => {
    const known = new Map<number, number | null>();
    for (;;) {
      const p = closestGrade(target, known, start);
      if (!("ask" in p)) return { p, asked: known.size };
      known.set(p.ask, prices(p.ask));
    }
  };
  it("목표에 가장 가까운 강화를 MAX_PROBES번 안에 찾는다", () => {
    const r = run(priceAt(6) * 1.1, 5);
    expect(r.p).toEqual({ grade: 6, price: priceAt(6), inBand: true });
    expect(r.asked).toBeLessThanOrEqual(MAX_PROBES);
  });
  it("금액대(±30%) 밖이면 inBand false, 거래가 없으면 none", () => {
    expect(run(priceAt(1) / 10, 5).p).toMatchObject({ grade: 1, inBand: false });
    expect(run(1e9, 5, () => null as unknown as number).p).toEqual({ none: true });
  });
});
