import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { LogRow, Slot } from "../price/price";
import type { OfficialRank } from "./parse";
import { createRankService, TTL_MS, type Store } from "./rank";

const TOP1 = readFileSync(new URL("./testdata/rank_inner-top1.html", import.meta.url), "utf8");
const NONE = readFileSync(new URL("./testdata/rank_inner-none.html", import.meta.url), "utf8");

function setup(reply: () => { status: number; body: string } | Error = () => ({ status: 200, body: TOP1 })) {
  let clock = Date.UTC(2026, 11, 17, 3);
  const cache = new Map<string, { data: OfficialRank | null; fetchedAt: Date }>();
  const stops: string[] = [], logs: LogRow[] = [], sent: string[] = [];
  let slot: Slot = { nextAt: 0, day: "", n: 0, ver: 0 };
  const store: Store = {
    read: async (k) => cache.get(k),
    write: async (k, data) => void cache.set(k, { data, fetchedAt: new Date(clock) }),
    stopReason: async () => stops[0] ?? null,
    setStop: async (r) => void stops.push(r),
    lastFormatError: async () => (logs.some((l) => l.result === "format") ? new Date(clock) : null),
    log: async (e) => void logs.push(e),
    slot: async () => ({ ...slot }),
    casSlot: async (ver, s) => (ver === slot.ver ? ((slot = { ...s, ver: ver + 1 }), true) : false),
  };
  const svc = createRankService({
    store,
    now: () => clock,
    fetch: async (url) => {
      sent.push(url);
      const r = reply();
      if (r instanceof Error) throw r;
      return new Response(r.body, { status: r.status });
    },
  });
  return { svc, cache, stops, logs, sent, advance: (ms: number) => { clock += ms; } };
}

describe("공식 랭킹 서비스", () => {
  it("구단주명 하나만 GET으로 묻고 1시간 캐시한다", async () => {
    const t = setup();
    expect(await t.svc.get("KT세비어")).toEqual({ ok: true, ranked: true, data: { division: 800, rank: 1, points: 3963.29 } });
    expect(t.sent).toEqual([`https://fconline.nexon.com/datacenter/rank_inner?rt=1vs1&n4seasonno=0&strCharacterName=${encodeURIComponent("KT세비어")}&n4pageno=1`]);
    t.advance(3000);
    expect(await t.svc.get("kt세비어")).toMatchObject({ ranked: true });
    expect(t.sent).toHaveLength(1);
    t.advance(TTL_MS);
    await t.svc.get("KT세비어");
    expect(t.sent).toHaveLength(2);
    // 로그에 구단주명을 남기지 않는다
    expect(t.logs).toEqual([expect.objectContaining({ spid: null, result: "ok", detail: "1위" }), expect.objectContaining({ result: "ok" })]);
  });
  it("순위 밖도 캐시한다", async () => {
    const t = setup(() => ({ status: 200, body: NONE }));
    expect(await t.svc.get("zzqq없는구단주xx")).toEqual({ ok: true, ranked: false });
    expect(await t.svc.get("zzqq없는구단주xx")).toEqual({ ok: true, ranked: false });
    expect(t.sent).toHaveLength(1);
  });
  it("차례가 아니면 묻지 않고 받는 중", async () => {
    const t = setup();
    await t.svc.get("a");
    expect(await t.svc.get("b")).toEqual({ ok: false, reason: "받는 중", wait: true });
    expect(t.sent).toHaveLength(1);
  });
  it("차단이면 전역 중지를 켜고 그 뒤로 묻지 않는다", async () => {
    const t = setup(() => ({ status: 403, body: "" }));
    expect(await t.svc.get("a")).toMatchObject({ ok: false });
    expect(t.stops).toHaveLength(1);
    expect(t.stops[0]).not.toContain("a");
    t.advance(5000);
    await t.svc.get("b");
    expect(t.sent).toHaveLength(1);
  });
  it("형식이 바뀌면 format 로그를 남기고 쉰다", async () => {
    const t = setup(() => ({ status: 200, body: "<html>새 화면</html>" }));
    expect(await t.svc.get("a")).toMatchObject({ ok: false });
    expect(t.logs[0].result).toBe("format");
    t.advance(5000);
    await t.svc.get("b");
    expect(t.sent).toHaveLength(1);
    expect(t.cache.size).toBe(0);
  });
  it("잘못된 구단주명은 묻지 않는다", async () => {
    const t = setup();
    expect(await t.svc.get(" ")).toMatchObject({ ok: false });
    expect(await t.svc.get("x".repeat(31))).toMatchObject({ ok: false });
    expect(t.sent).toHaveLength(0);
  });
});
