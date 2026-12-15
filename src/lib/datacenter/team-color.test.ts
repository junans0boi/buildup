import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Db, Requester } from "./collect";
import { FormatError } from "./parse";
import { collectTeamColors, detailPath, parseTeamColorDetail, parseTeamColorList, TC_SQL } from "./team-color";

// 실제 응답(2026-12-15)에서 '적용 선수 목록' 앞까지만 잘라 둔 것.
const sample = (id: number) => readFileSync(new URL(`./testdata/TeamColorDetail-${id}.html`, import.meta.url), "utf8");
const item = (id: number) => `<div class="teamcolor_item"><a onclick="DataCenter.GetTeamColorDetail(${id}); return false;"></a></div>`;

describe("parseTeamColorDetail", () => {
  it("롬바르디아 FC: 3·6·8·11명 단계와 세부 능력치", () => {
    expect(parseTeamColorDetail(sample(1023), 1023)).toEqual({
      id: 1023,
      name: "롬바르디아 FC",
      description: "롬바르디아 FC 선수들로 구성된 팀컬러입니다.",
      minGrade: null,
      levels: [
        { need: 3, ovr: 1, stats: {} },
        { need: 6, ovr: 3, stats: {} },
        { need: 8, ovr: 3, stats: { "골 결정력": 2, "중거리 슛": 1 } },
        { need: 11, ovr: 4, stats: { "골 결정력": 3, "중거리 슛": 3 } },
      ],
    });
  });
  it("금빛 물결: 8강 이상 5명 +3 / 8명 +4", () => {
    const d = parseTeamColorDetail(sample(10001), 10001);
    expect(d.minGrade).toBe(8);
    expect(d.levels).toEqual([{ need: 5, ovr: 3, stats: {} }, { need: 8, ovr: 4, stats: {} }]);
  });
  it("관계 팀컬러(lvs1): 5명 1단계 세부만", () => {
    expect(parseTeamColorDetail(sample(30007), 30007).levels).toEqual([{ need: 5, ovr: 0, stats: { "골 결정력": 3, "슛 파워": 2 } }]);
  });
  it("단계 블록이 없으면 효과 없음(빈 배열)", () => {
    const html = sample(30007).replace(/<div class="level [\s\S]*/, "</div></div>");
    expect(parseTeamColorDetail(html, 30007).levels).toEqual([]);
  });
  it("형식이 바뀌면 throw", () => {
    expect(() => parseTeamColorDetail(sample(30007).replace(/<div class="content_header">[\s\S]*/, ""), 30007)).toThrow(FormatError);
    expect(() => parseTeamColorDetail("<html>점검 중</html>", 1)).toThrow(FormatError);
    expect(() => parseTeamColorDetail(sample(1023).replace("골 결정력", "골결정"), 1023)).toThrow(FormatError);
  });
});

describe("parseTeamColorList", () => {
  it("id 중복을 뺀다", () => expect(parseTeamColorList(item(1000) + item(40187) + item(1000))).toEqual([1000, 40187]));
  it("목록 영역이 없으면 throw", () => expect(() => parseTeamColorList("<html></html>")).toThrow(FormatError));
});

function fakes(replies: Record<string, { status: number; body: string }>, done: number[]) {
  const saved: unknown[][] = [];
  const logs: unknown[][] = [];
  const paths: string[] = [];
  const db: Db = {
    async query(text, v = []) {
      if (text === TC_SQL.done) return { rows: done.map((id) => ({ id })) };
      if (text === TC_SQL.save) saved.push(v);
      if (text === TC_SQL.log) logs.push(v);
      return { rows: [] };
    },
  };
  const req: Requester = {
    async get(path) {
      paths.push(path);
      return { ms: 100, ...(replies[path] ?? { status: 200, body: '<div class="search_teamcolor_type"></div>' }) };
    },
    postAbility: () => Promise.reject(new Error("안 씀")),
    get count() {
      return paths.length;
    },
  };
  return { db, req, saved, logs, paths };
}

describe("collectTeamColors", () => {
  const lists = {
    "/datacenter/teamcolor?strTeamColorCategory=,affiliation,": { status: 200, body: item(1023) + item(1000) },
    "/datacenter/teamcolor?strTeamColorCategory=,enhance,": { status: 200, body: item(10001) },
    "/datacenter/teamcolor?strTeamColorType=,club,": { status: 200, body: item(1023) + item(1000) },
    "/datacenter/teamcolor?strTeamColorType=,grade,": { status: 200, body: item(10001) },
  };
  it("이미 받은 id는 건너뛰고 종류·타입을 붙여 저장한다", async () => {
    const f = fakes({ ...lists, [detailPath(1023)]: { status: 200, body: sample(1023) }, [detailPath(10001)]: { status: 200, body: sample(10001) } }, [1000]);
    const r = await collectTeamColors(f.db, f.req);
    expect(r).toEqual({ saved: 2, requests: 10, stopped: null });
    expect(f.paths).not.toContain(detailPath(1000));
    expect(f.saved.map((v) => v.slice(0, 4))).toEqual([[1023, "롬바르디아 FC", "affiliation", "club"], [10001, "금빛 물결", "enhance", "grade"]]);
    expect(f.logs.every((l) => l[0] === "team-color")).toBe(true);
  });
  it("403이면 기록하고 그 자리에서 멈춘다", async () => {
    const f = fakes({ ...lists, [detailPath(1023)]: { status: 403, body: "" } }, []);
    const r = await collectTeamColors(f.db, f.req);
    expect(r.saved).toBe(0);
    expect(r.stopped).toMatch(/403/);
    expect(f.paths.at(-1)).toBe(detailPath(1023));
    expect(f.logs.at(-1)?.[5]).toBe("block");
  });
});
