import { describe, expect, it } from "vitest";
import { createNexonClient, memoryStore } from "./client";
import { collectMeta, parseClasses, parseDivisions, parseMatchTypes, parsePlayers, parsePositions, type Queryable } from "./meta";

describe("메타 파싱", () => {
  it("spid를 클래스 3자리와 pid 6자리로 나눈다", () => {
    expect(parsePlayers([{ id: 202126, name: "해리 케인" }, { id: 805200104, name: "손흥민" }])).toEqual([
      { spid: 202126, name: "해리 케인", classId: 0, pid: 202126 },
      { spid: 805200104, name: "손흥민", classId: 805, pid: 200104 },
    ]);
  });
  it("나머지 메타를 읽는다", () => {
    expect(parseClasses([{ class: 101, className: "ICON", classImg: "x.png" }, { class: 3, className: "A" }])).toEqual([
      { id: 101, name: "ICON", img: "x.png" }, { id: 3, name: "A", img: null }]);
    expect(parsePositions([{ spposition: 0, desc: "GK" }])).toEqual([{ id: 0, name: "GK" }]);
    expect(parseDivisions([{ divisionId: 800, divisionName: "슈퍼챔피언스" }])).toEqual([{ id: 800, name: "슈퍼챔피언스" }]);
    expect(parseMatchTypes([{ matchtype: 50, desc: "공식경기" }])).toEqual([{ id: 50, name: "공식경기" }]);
  });
  it("모양이 다르면 저장하지 않고 던진다", () => {
    expect(() => parsePlayers([])).toThrow();
    expect(() => parsePlayers({ a: 1 })).toThrow();
    expect(() => parsePlayers([{ id: "x", name: "a" }])).toThrow(/id/);
    expect(() => parseClasses([{ class: 1 }])).toThrow(/className/);
  });
});

describe("collectMeta", () => {
  const data: Record<string, unknown> = {
    class: [{ class: 101, className: "ICON", classImg: "x" }],
    spposition: [{ spposition: 0, desc: "GK" }],
    division: [{ divisionId: 800, divisionName: "슈퍼챔피언스" }],
    matchtype: [{ matchtype: 50, desc: "공식경기" }],
    spid: [{ id: 101202126, name: "해리 케인" }],
  };
  const make = (fail?: string) => {
    const sql: string[] = [];
    const db: Queryable = { query: async (t) => (sql.push(t), { rowCount: 1 }) };
    const client = createNexonClient({
      store: memoryStore(), minIntervalMs: 0,
      fetchImpl: (async (u: URL) => {
        const name = String(u).split("/").pop()!.replace(".json", "");
        return new Response(JSON.stringify(name === fail ? { bad: 1 } : data[name]));
      }) as unknown as typeof fetch,
    });
    return { sql, db, client };
  };
  it("5종을 모두 저장하고 기록을 남긴다", async () => {
    const { sql, db, client } = make();
    const r = await collectMeta(client, db);
    expect(r.map((x) => x.source)).toEqual(["class", "spposition", "division", "matchtype", "spid"]);
    expect(sql.filter((s) => s.includes("insert into meta_"))).toHaveLength(5);
    expect(sql.filter((s) => s.includes("collect_log"))).toHaveLength(5);
  });
  it("한 종류가 잘못되면 그 자리에서 멈추고 오류를 기록한다", async () => {
    const { sql, db, client } = make("division");
    await expect(collectMeta(client, db)).rejects.toThrow(/division/);
    expect(sql.some((s) => s.includes("'error'"))).toBe(true);
    expect(sql.some((s) => s.includes("insert into meta_matchtype"))).toBe(false);
  });
});
