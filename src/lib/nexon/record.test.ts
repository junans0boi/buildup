import { describe, expect, it } from "vitest";
import { cached, type CacheDb } from "./cache";
import { createNexonClient, memoryStore } from "./client";
import { NicknameNotFoundError, createRecordApi, parseBasic, parseMatchDetail, parseMatchIds, parseMaxDivisions } from "./record";

const side = (ouid: string, result: string, goals: number, extra: Record<string, unknown> = {}) => ({
  ouid,
  nickname: `nick-${ouid}`,
  matchDetail: { matchResult: result, matchEndType: 0, possession: 50, averageRating: 6.5, controller: "pad" },
  shoot: { shootTotal: 4, effectiveShootTotal: 2, goalTotal: goals, goalTotalDisplay: goals, shootInPenalty: 3, goalInPenalty: goals, shootOutPenalty: 1, goalOutPenalty: 0, shootHeading: 0, goalHeading: 0 },
  shootDetail: [{ goalTime: 600, x: 0.9, y: 0.5, type: 1, result: 3, assist: false, inPenalty: true }],
  pass: Object.fromEntries(
    ["pass", "shortPass", "longPass", "bouncingLobPass", "drivenGroundPass", "throughPass", "lobbedThroughPass"].flatMap((k) => [[`${k}Try`, 10], [`${k}Success`, 7]]),
  ),
  defence: { blockTry: 2, blockSuccess: 1, tackleTry: 4, tackleSuccess: 3 },
  player: [{ spId: 100000001, spPosition: 25, spGrade: 5, status: { spRating: 7.2, goal: goals, assist: 0, shoot: 4, effectiveShoot: 2, dribbleTry: 3, dribbleSuccess: 2, passTry: 20, passSuccess: 15, tackle: 1 } }],
  ...extra,
});
const detail = (id = "m1") => ({ matchId: id, matchDate: "2026-01-02T03:04:05", matchType: 50, matchInfo: [side("o1", "승", 2), side("o2", "패", 1)] });

describe("파서", () => {
  it("경기 상세를 요약 형태로 바꾼다", () => {
    const m = parseMatchDetail(detail());
    expect(m.sides[0]).toMatchObject({ ouid: "o1", result: "승", goals: 2, possession: 50 });
    expect(m.sides[0].pass.short).toEqual({ try: 10, success: 7 });
    expect(m.sides[0].players[0]).toMatchObject({ spId: 100000001, position: 25, rating: 7.2, passTry: 20, passSuccess: 15, tackle: 1 });
  });
  it("몰수패 쪽의 null 통계는 0으로 읽지만, 정상 경기의 null은 throw한다", () => {
    const nulls = (o: Record<string, unknown>) => Object.fromEntries(Object.keys(o).map((k) => [k, null]));
    const loser = side("o2", "패", 0);
    const forfeit = {
      ...loser,
      matchDetail: { ...nulls(loser.matchDetail), matchResult: "패", matchEndType: 2 },
      shoot: { ...nulls(loser.shoot), goalTotalDisplay: 0 },
      shootDetail: null,
      pass: null,
      defence: null,
      player: null,
    };
    const winner = side("o1", "승", 3);
    winner.matchDetail.matchEndType = 1;
    const ok = parseMatchDetail({ ...detail(), matchInfo: [winner, forfeit] });
    expect(ok.sides[1]).toMatchObject({ endType: 2, goals: 0, possession: 0, shots: [], players: [] });
    const bad = side("o2", "패", 0);
    (bad.matchDetail as Record<string, unknown>).possession = null;
    expect(() => parseMatchDetail({ ...detail(), matchInfo: [side("o1", "승", 1), bad] })).toThrow("'possession'");
  });
  it("형태가 다르면 어느 필드인지 알려 주며 throw한다", () => {
    const bad = detail();
    delete (bad.matchInfo[0].shoot as Record<string, unknown>).goalTotalDisplay;
    expect(() => parseMatchDetail(bad)).toThrow("'goalTotalDisplay'");
    expect(() => parseMatchDetail({ ...detail(), matchInfo: [] })).toThrow("1~2팀");
    expect(parseMatchDetail({ ...detail(), matchInfo: [side("o1", "승", 1)] }).sides).toHaveLength(1);
    expect(() => parseMatchDetail({ ...detail(), matchInfo: [side("o1", "?", 1), side("o2", "패", 1)] })).toThrow("matchResult");
    expect(() => parseBasic({ ouid: "a", nickname: "b", level: "7" })).toThrow("'level'");
    expect(() => parseMatchIds({})).toThrow("배열");
    expect(() => parseMaxDivisions([{ matchType: 50 }])).toThrow("'division'");
  });
});

const memDb = () => {
  const rows = new Map<string, unknown>();
  const db: CacheDb = {
    async query(text, values = []) {
      if (text.startsWith("select")) return { rows: rows.has(String(values[0])) ? [{ body: rows.get(String(values[0])) }] : [] };
      if (text.startsWith("delete")) return { rows: [] };
      rows.set(String(values[0]), JSON.parse(String(values[1])));
      return { rows: [] };
    },
  };
  return db;
};

describe("캐시와 API", () => {
  it("같은 키는 두 번째부터 호출하지 않는다", async () => {
    const db = memDb();
    let n = 0;
    const load = async () => ({ v: ++n });
    expect(await cached(db, "k", 60, load)).toEqual({ v: 1 });
    expect(await cached(db, "k", 60, load)).toEqual({ v: 1 });
    expect(n).toBe(1);
  });

  it("경기 상세는 한 번만 요청한다", async () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls++;
      return new Response(JSON.stringify(detail()), { status: 200 });
    }) as typeof fetch;
    const client = createNexonClient({ apiKey: "test", fetchImpl, store: memoryStore(), minIntervalMs: 0 });
    const api = createRecordApi(client, memDb());
    await api.matchDetail("m1");
    await api.matchDetail("m1");
    expect(calls).toBe(1);
  });

  it("없는 닉네임은 NicknameNotFoundError", async () => {
    const fetchImpl = (async () => new Response(JSON.stringify({ error: { name: "OPENAPI00004" } }), { status: 400 })) as typeof fetch;
    const client = createNexonClient({ apiKey: "test", fetchImpl, store: memoryStore(), minIntervalMs: 0 });
    await expect(createRecordApi(client, memDb()).findOuid("없는닉")).rejects.toBeInstanceOf(NicknameNotFoundError);
  });
});

describe("recentMatchIds", () => {
  it("20 → 50 → 100판을 offset 구간으로 받고, 앞 구간 캐시를 다시 쓴다", async () => {
    const asked: string[] = [];
    const fetchImpl = (async (url: URL) => {
      const offset = Number(url.searchParams.get("offset"));
      const limit = Number(url.searchParams.get("limit"));
      asked.push(`${offset}+${limit}`);
      // 구간 경계에 새 경기가 끼어 19가 두 번 오는 경우
      return new Response(JSON.stringify(Array.from({ length: limit }, (_, i) => `m${offset === 20 && i === 0 ? 19 : offset + i}`)), { status: 200 });
    }) as unknown as typeof fetch;
    const client = createNexonClient({ apiKey: "test", fetchImpl, store: memoryStore(), minIntervalMs: 0 });
    const api = createRecordApi(client, memDb());
    expect(await api.recentMatchIds("o", 50, 20)).toHaveLength(20);
    const fifty = await api.recentMatchIds("o", 50, 50);
    expect(fifty).toHaveLength(49);
    expect(new Set(fifty).size).toBe(49);
    expect(await api.recentMatchIds("o", 50, 100)).toHaveLength(99);
    expect(asked).toEqual(["0+20", "20+30", "50+50"]);
  });
});
