import pg from "pg";
import { describe, expect, it } from "vitest";
import { abilityHtml } from "./fixtures";
import { createRequester, type Db, type Deps } from "./collect";
import { claim, collectorName, DETAIL_PRIORITY, isSlow, runWorker, seed, SQL } from "./worker";

const ABILITY = abilityHtml(() => "80");

/** 가짜 시계·fetch. respond가 [상태, 본문, 응답 시간]을 정한다. */
function fake(respond: (n: number) => [number, string, number?] | Error) {
  let t = 0;
  const calls: { at: number; body: string }[] = [];
  const deps: Deps = {
    now: () => t,
    sleep: async (ms) => void (t += ms),
    fetch: async (_url, init) => {
      calls.push({ at: t, body: String(init.body) });
      const r = respond(calls.length - 1);
      if (r instanceof Error) throw r;
      t += r[2] ?? 100;
      return new Response(r[1], { status: r[0] });
    },
  };
  return { deps, calls };
}

/** 여러 기기가 함께 쓰는 가짜 DB. worker.ts의 SQL 상수로 구분한다. */
function fakeDb(spids: number[]) {
  const queue = new Map(spids.map((s) => [s, { status: "pending", collector: null as string | null }]));
  const stops: { collector: string; reason: string; stopped_at: Date; cleared_at: Date | null }[] = [];
  const logs: unknown[][] = [];
  const runs: unknown[][] = [];
  const saved: number[] = [];
  const db: Db = {
    async query(text, v = []) {
      if (text === SQL.claim) {
        const picked = [...queue].filter(([, q]) => q.status === "pending").slice(0, v[1] as number);
        for (const [, q] of picked) Object.assign(q, { status: "running", collector: v[0] });
        return { rows: picked.map(([spid]) => ({ spid, priority: 0 })) };
      }
      if (text === SQL.release) for (const s of v[0] as number[]) if (queue.get(s)!.collector === v[1]) Object.assign(queue.get(s)!, { status: "pending", collector: null });
      if (text === SQL.finish) queue.get(v[0] as number)!.status = v[1] as string;
      if (text === SQL.activeStop) return { rows: stops.filter((s) => !s.cleared_at).slice(0, 1) };
      if (text === SQL.setStop) stops.push({ collector: v[0] as string, reason: v[1] as string, stopped_at: new Date(), cleared_at: null });
      if (text === SQL.log) logs.push(v);
      if (text === SQL.collectLog) runs.push(v);
      if (text.startsWith("insert into datacenter_player")) saved.push(v[0] as number);
      return { rows: [] };
    },
  };
  const statuses = () => Object.fromEntries([...queue].map(([s, q]) => [s, q.status]));
  return { db, stops, logs, runs, saved, statuses };
}

function worker(db: Db, deps: Deps, name = "B", limit = 100) {
  const lines: string[] = [];
  const run = runWorker({ db, req: createRequester(deps, { maxRequests: limit }), name, limit, writeLine: async (l) => void lines.push(l) });
  return { run, lines };
}

describe("runWorker", () => {
  it("큐 카드를 받아 저장하고, 요청마다 DB와 파일에 기기·spid·상태·크기·응답 시간·결과를 남긴다", async () => {
    const { deps, calls } = fake(() => [200, ABILITY]);
    const f = fakeDb([11, 22, 33]);
    const { run, lines } = worker(f.db, deps);
    expect(await run).toEqual({ saved: 3, requests: 3, stopped: null });
    expect(calls.map((c) => c.body.match(/^spid=(\d+)/)![1])).toEqual(["11", "22", "33"]);
    expect(f.saved).toEqual([11, 22, 33]);
    expect(f.statuses()).toEqual({ 11: "done", 22: "done", 33: "done" });
    expect(f.logs[0]).toEqual(["B", 11, 200, Buffer.byteLength(ABILITY), 100, "ok", null]);
    expect(lines).toHaveLength(3);
    expect(lines[1].split("\t").slice(1)).toEqual(["B", "22", "200", String(Buffer.byteLength(ABILITY)), "100ms", "ok", ""]);
    expect(f.runs).toEqual([["datacenter", 3, "ok", null, "B"]]);
  });

  it("기기별 하루 상한(limit)까지만 보내고, 요청 사이는 3초 이상 띄운다", async () => {
    const { deps, calls } = fake(() => [200, ABILITY]);
    const f = fakeDb([1, 2, 3, 4, 5]);
    const r = await worker(f.db, deps, "B", 2).run;
    expect(r.requests).toBe(2);
    expect(calls[1].at - calls[0].at).toBeGreaterThanOrEqual(3000);
    expect(f.statuses()).toEqual({ 1: "done", 2: "done", 3: "pending", 4: "pending", 5: "pending" }); // 상한만큼만 가져간다
  });

  it.each([
    [403, ABILITY, "403", "block"],
    [429, ABILITY, "429", "block"],
    [302, "", "리다이렉트", "block"],
    [200, "<div>captcha</div>", "캡차", "block"],
    [200, "<div>바뀐 형식</div>", "PlayerAbility", "format"],
  ])("%i 응답이면 전역 중지 플래그를 켜고, 다른 기기는 요청을 하나도 보내지 않는다", async (status, body, why, result) => {
    const a = fake((n) => (n === 1 ? [status, body] : [200, ABILITY]));
    const f = fakeDb([11, 22, 33, 44]);
    const ra = await worker(f.db, a.deps, "C").run;
    expect(a.calls).toHaveLength(2); // 재시도·다음 카드 없음
    expect(ra.stopped).toMatch(why);
    expect(f.stops).toHaveLength(1);
    expect(f.stops[0]).toMatchObject({ collector: "C", reason: expect.stringContaining(why) });
    expect(f.logs[1].slice(0, 3)).toEqual(["C", 22, status]);
    expect(f.logs[1][5]).toBe(result);
    // 차단된 카드는 대기로 돌리고, 형식 오류 카드는 실패로 남긴다. 아직 안 보낸 카드는 대기로 돌린다.
    expect(f.statuses()).toEqual({ 11: "done", 22: result === "format" ? "failed" : "pending", 33: "pending", 44: "pending" });

    const b = fake(() => [200, ABILITY]);
    const rb = await worker(f.db, b.deps, "D").run;
    expect(b.calls).toHaveLength(0);
    expect(rb.stopped).toMatch("C");
    expect(f.runs.at(-1)).toEqual(["datacenter", 0, "error", rb.stopped, "D"]);
  });

  it("다른 기기가 도중에 플래그를 켜면 다음 요청 전에 멈춘다", async () => {
    const f = fakeDb([1, 2, 3]);
    const { deps, calls } = fake((n) => {
      if (n === 0) void f.db.query(SQL.setStop, ["E", "spid 9: 403"]);
      return [200, ABILITY];
    });
    const r = await worker(f.db, deps).run;
    expect(calls).toHaveLength(1);
    expect(r.stopped).toMatch("E: spid 9: 403");
    expect(f.statuses()).toEqual({ 1: "done", 2: "pending", 3: "pending" });
  });

  it("한 건만 튀면 계속 받는다", async () => {
    const { deps, calls } = fake((n) => [200, ABILITY, n === 10 ? 2400 : 300]);
    const f = fakeDb(Array.from({ length: 15 }, (_, i) => i + 1));
    const r = await worker(f.db, deps).run;
    expect(calls).toHaveLength(15);
    expect(r.stopped).toBeNull();
    expect(f.logs[10][5]).toBe("slow");
    expect(f.stops).toHaveLength(0);
  });

  it("최근 3건 중 2건이 중앙값의 5배 이상 느리면 차단 조짐으로 보고 전체를 멈춘다", async () => {
    const { deps, calls } = fake((n) => [200, ABILITY, n < 10 || n === 11 ? 300 : 2000]);
    const f = fakeDb(Array.from({ length: 15 }, (_, i) => i + 1));
    const r = await worker(f.db, deps).run;
    expect(calls).toHaveLength(13);
    expect(r.stopped).toMatch("차단 조짐");
    expect(f.logs.at(-1)!.slice(4, 6)).toEqual([2000, "slow"]);
    expect(f.stops).toHaveLength(1);
  });

  it("응답 시간 초과는 전체를, 이 기기의 네트워크 오류는 이 기기만 멈춘다", async () => {
    const timeout = Object.assign(new Error("timed out"), { name: "TimeoutError" });
    const t = fakeDb([1, 2]);
    expect((await worker(t.db, fake(() => timeout).deps).run).stopped).toMatch("응답 없음");
    expect(t.stops).toHaveLength(1);
    expect(t.logs[0][5]).toBe("slow");

    const n = fakeDb([1, 2]);
    expect((await worker(n.db, fake(() => new TypeError("fetch failed")).deps).run).stopped).toMatch("이 기기만");
    expect(n.stops).toHaveLength(0);
    expect(n.logs[0][5]).toBe("error");
    expect(n.statuses()).toEqual({ 1: "pending", 2: "pending" });
  });
});

describe("isSlow", () => {
  it("표본이 적거나, 2초 미만이거나, 중앙값 5배 미만이면 느리지 않다", () => {
    expect(isSlow([100, 100], 5000)).toBe(false);
    expect(isSlow(Array(20).fill(100), 1900)).toBe(false);
    expect(isSlow(Array(20).fill(500), 2400)).toBe(false);
    expect(isSlow(Array(20).fill(400), 2000)).toBe(true);
    expect(isSlow([...Array(30).fill(5000), ...Array(20).fill(300)], 1600)).toBe(false); // 최근 20건만 본다
  });
});

describe("collectorName", () => {
  it("영문·숫자·-·_만 받는다(로그 파일 이름에 들어감)", () => {
    expect(collectorName("B-m1")).toBe("B-m1");
    for (const bad of [undefined, "", "../x", "a b", "기기"]) expect(() => collectorName(bad)).toThrow("COLLECTOR_NAME");
  });
});

describe("seed", () => {
  it("큐를 채운 뒤 카드 정보가 빈 카드를 다시 넣는다(seed가 done으로 되돌리므로 이 순서)", async () => {
    const texts: string[] = [];
    await seed({ query: async (t) => (texts.push(t), { rows: [] }) });
    expect(texts.slice(0, 2)).toEqual([SQL.seed, SQL.requeueDetails]);
  });
});

// 실제 PostgreSQL로 SKIP LOCKED를 확인한다. DATABASE_URL이 있을 때만(`DATABASE_URL=postgres:///buildup pnpm test`). 임시 스키마를 만들고 지운다.
describe.skipIf(!process.env.DATABASE_URL)("claim (실제 DB)", () => {
  it("여러 기기가 동시에 가져가도 같은 카드를 두 번 주지 않는다", async () => {
    const schema = `test_dc_queue_${process.pid}`;
    const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, options: `-c search_path=${schema}`, max: 5 });
    try {
      await admin.query(`create schema ${schema}; create table ${schema}.datacenter_queue (like public.datacenter_queue including all)`);
      await admin.query(`insert into ${schema}.datacenter_queue (spid, priority) select g, g % 3 from generate_series(1, 200) g`);
      const take = async (name: string) => {
        const got: number[] = [];
        for (let b; (b = await claim(pool, name, 7)).length; ) got.push(...b);
        return got;
      };
      const all = (await Promise.all(["A", "B", "C", "D", "E"].map(take))).flat();
      expect(all).toHaveLength(200);
      expect(new Set(all).size).toBe(200);
      // 오래 멈춘 running은 다음 claim 때 대기로 돌아간다.
      await admin.query(`update ${schema}.datacenter_queue set attempted_at = now() - interval '11 minutes' where spid = 5`);
      expect(await claim(pool, "B", 10)).toEqual([5]);
    } finally {
      await admin.query(`drop schema if exists ${schema} cascade`);
      await pool.end();
      await admin.end();
    }
  });
});

// 마이그레이션 200을 적용한 DB에서만 의미가 있다.
describe.skipIf(!process.env.DATABASE_URL)("카드 정보 다시 받기 (실제 DB)", () => {
  it("카드 정보가 없는 선수만 가장 큰 spid 한 장을 맨 뒤 우선순위로 다시 넣고, 새 카드가 먼저 나간다", async () => {
    const schema = `test_dc_detail_${process.pid}`;
    const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, options: `-c search_path=${schema}`, max: 2 });
    try {
      await admin.query(`create schema ${schema};
        create table ${schema}.datacenter_queue (like public.datacenter_queue including all);
        create table ${schema}.datacenter_player (like public.datacenter_player including all)`);
      // 선수 1: 두 장 모두 정보 없음 → 큰 spid 한 장만. 선수 2: 한 장에 국적 있음 → 그대로. 선수 5: 이미 대기 중인 카드 있음 → 그대로.
      // 3: 새 카드(대기), 4: 실패 카드(그대로 둔다)
      await admin.query(`insert into ${schema}.datacenter_queue (spid, priority, status) values
        (101000001, 0, 'done'), (102000001, 0, 'done'), (101000002, 0, 'done'), (102000002, 0, 'done'),
        (3, 2, 'pending'), (4, 1, 'failed'), (101000005, 0, 'done'), (102000005, 2, 'pending')`);
      await admin.query(`insert into ${schema}.datacenter_player (spid, stats, nation_id) values
        (101000001, '{}', null), (102000001, '{}', null), (101000002, '{}', 14), (102000002, '{}', null), (4, '{}', null), (101000005, '{}', null)`);
      await pool.query(SQL.requeueDetails);
      const q = (await admin.query(`select spid, priority, status from ${schema}.datacenter_queue where status = 'pending' or priority = ${DETAIL_PRIORITY} order by spid`)).rows;
      expect(q).toEqual([
        { spid: 3, priority: 2, status: "pending" },
        { spid: 102000001, priority: DETAIL_PRIORITY, status: "pending" },
        { spid: 102000005, priority: 2, status: "pending" },
      ]);
      expect(await claim(pool, "B", 2)).toEqual([3, 102000005]);
      expect(await claim(pool, "B", 1)).toEqual([102000001]);
    } finally {
      await admin.query(`drop schema if exists ${schema} cascade`);
      await pool.end();
      await admin.end();
    }
  });
});
