import { describe, expect, it } from "vitest";
import { createNexonClient, memoryStore } from "./client";
import { collectRanker, parseRankerStats, type RankerDb } from "./ranker";

const status = { shoot: 2.1, effectiveShoot: 1.2, assist: 0.3, goal: 0.6, dribble: 40, dribbleTry: 5, dribbleSuccess: 4, passTry: 20, passSuccess: 17, block: 0.2, tackle: 0.4, matchCount: 20 };
const row = (spId: number, spPosition: number, extra: Record<string, unknown> = {}) => ({ spid: spId, spPosition, status, createDate: "2026-12-10T00:00:00", ...extra });

describe("parseRankerStats", () => {
  it("응답을 저장 형태로 바꾼다", () => {
    const [r] = parseRankerStats([row(100000001, 25)]);
    expect(r).toMatchObject({ spId: 100000001, position: 25, matchCount: 20, createDate: "2026-12-10T00:00:00" });
    expect(r.stats.passSuccess).toBe(17);
    expect("matchCount" in r.stats).toBe(false);
  });
  it("빈 배열은 그대로 통과한다(랭커 기록이 없는 선수)", () => {
    expect(parseRankerStats([])).toEqual([]);
  });
  it("형태가 다르면 throw한다", () => {
    expect(() => parseRankerStats({})).toThrow("배열");
    expect(() => parseRankerStats([row(1, 25, { status: null })])).toThrow("status");
    expect(() => parseRankerStats([row(1, 25, { status: { ...status, goal: "0.6" } })])).toThrow("goal");
    expect(() => parseRankerStats([row(1, 25, { status: { ...status, matchCount: 1.5 } })])).toThrow("matchCount");
    expect(() => parseRankerStats([row(1, 25, { createDate: 1 })])).toThrow("createDate");
  });
});

describe("collectRanker", () => {
  const setup = () => {
    const urls: URL[] = [];
    const saved: unknown[][] = [];
    const client = createNexonClient({
      apiKey: "test",
      minIntervalMs: 0,
      store: memoryStore(),
      fetchImpl: (async (u: URL) => {
        urls.push(u);
        const players = JSON.parse(u.searchParams.get("players")!) as { id: number; po: number }[];
        return new Response(JSON.stringify(players.map((p) => row(p.id, p.po))));
      }) as unknown as typeof fetch,
    });
    const db: RankerDb = { query: async (_sql, values) => (saved.push(values ?? []), { rows: [] }) };
    const pairs = Array.from({ length: 120 }, (_, i) => ({ spId: 100000000 + i, position: 25 }));
    return { urls, saved, client, db, pairs };
  };

  it("50개씩 나눠 호출하고 저장한다", async () => {
    const { urls, saved, client, db, pairs } = setup();
    expect(await collectRanker(client, db, { matchType: 50, pairs, maxCalls: 10 })).toEqual({ calls: 3, saved: 120, skipped: 0 });
    expect(urls.map((u) => (JSON.parse(u.searchParams.get("players")!) as unknown[]).length)).toEqual([50, 50, 20]);
    expect(urls[0].pathname).toBe("/fconline/v1/ranker-stats");
    expect(urls[0].searchParams.get("matchtype")).toBe("50");
    expect(saved).toHaveLength(3);
    expect(saved[0][0]).toBe(50);
  });
  it("최대 호출 수에서 멈추고 남은 후보 수를 알린다", async () => {
    const { urls, client, db, pairs } = setup();
    expect(await collectRanker(client, db, { matchType: 50, pairs, maxCalls: 1 })).toEqual({ calls: 1, saved: 50, skipped: 70 });
    expect(urls).toHaveLength(1);
  });
});
