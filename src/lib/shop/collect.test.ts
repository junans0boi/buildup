import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { collectShop, DAILY_CAP, GAP_MS } from "./collect";

const read = (f: string) => readFileSync(join(__dirname, "testdata", f), "utf8");

function fake(opts: { todayN?: number } = {}) {
  let t = 0;
  const calls: { url: string; at: number; body?: string }[] = [];
  const writes: { sql: string; v: unknown[] }[] = [];
  const deps = {
    now: () => t,
    sleep: async (ms: number) => void (t += ms),
    fetch: async (url: string, init: RequestInit) => {
      calls.push({ url, at: t, body: init.body as string | undefined });
      const body = url.includes("/Shop/List") ? read("shop-list.html")
        : url.includes("iteminfo") ? "<title>보안 검사</title>"
        : url.endsWith("/datacenter/index") ? read("datacenter-seasons.html")
        : url.endsWith("/datacenter/PlayerList") ? read("PlayerList-dr-11.html") : "";
      return new Response(body, { status: url.includes("iteminfo") ? 403 : 200 });
    },
  };
  const db = {
    query: async (sql: string, v: unknown[] = []) => {
      if (sql.startsWith("select sn, title, rows, fetched_at from shop_part"))
        return { rows: [
          { sn: 25982, title: "[50억 기회] 윈터 금고", rows: [{ grade: "BP", item: "5000000000", count: 1, pct: 1 }, { grade: "BP", item: "1000000000", count: 1, pct: 40 }, { grade: "BP", item: "700000000", count: 1, pct: 59 }], fetched_at: new Date(0) },
          { sn: 24581, title: "[동일확률] SPT 포함 Top Price 6530 (1강)", rows: [1, 2, 3].map((r) => ({ grade: "DR", item: `개봉일 0~1시 사이 기준가 TOP ${r}`, count: 1, pct: 100 / 3 })), fetched_at: new Date(0) },
        ] };
      if (sql.includes("from datacenter_stop")) return { rows: [] };
      if (sql.includes("count(*)::int as n from datacenter_request_log")) return { rows: [{ n: opts.todayN ?? 0 }] };
      writes.push({ sql, v });
      return { rows: [] };
    },
  };
  return { deps, db, calls, writes };
}

describe("collectShop", () => {
  it("iteminfo가 막히면 저장된 표로 계산하고, 데이터센터는 2.5초 간격으로 받는다", async () => {
    const f = fake();
    const r = await collectShop(f.db, f.deps, () => {});
    expect(r.products).toBe(7);
    expect(r.notes.some((n) => n.includes("iteminfo 막힘"))).toBe(true);
    expect(r.notes.some((n) => n.includes("구성품 sn 모름: [DR 11강 기회] 행운의 15칸 뽑기 상자"))).toBe(true);
    for (let i = 1; i < f.calls.length; i++) expect(f.calls[i].at - f.calls[i - 1].at).toBeGreaterThanOrEqual(GAP_MS);
    const pl = f.calls.find((c) => c.url.endsWith("/PlayerList"))!;
    expect(new URLSearchParams(pl.body).get("strSeason")).toBe(",881,");
    expect(new URLSearchParams(pl.body).get("n1Strong")).toBe("1");
    const saved = f.writes.filter((w) => w.sql.startsWith("insert into pack_value"));
    expect(saved.map((w) => w.v[0])).toEqual([25982, 24581]);
    expect(saved[0].v[1]).toBeCloseTo(0.01 * 50e8 + 0.4 * 10e8 + 0.59 * 7e8); // 윈터 금고 8.63억
    expect(saved[1].v[1]).toBeCloseTo((172e6 + 125e6 + 125e6) / 3); // 두 장의 1강 값, 3위는 마지막 값으로 채움
    expect(saved[1].v[5]).toBe(true); // 목록이 모자라 하한
    expect(f.writes.filter((w) => w.sql.includes("datacenter_request_log"))).toHaveLength(2);
  });
  it("오늘 데이터센터 상한을 다 썼으면 선수 가치를 받지 않는다", async () => {
    const f = fake({ todayN: DAILY_CAP });
    const r = await collectShop(f.db, f.deps, () => {});
    expect(f.calls.some((c) => c.url.includes("datacenter"))).toBe(false);
    expect(r.notes.some((n) => n.includes("하루 상한"))).toBe(true);
    expect(f.writes.filter((w) => w.sql.startsWith("insert into pack_value")).map((w) => w.v[0])).toEqual([25982]);
  });
});
