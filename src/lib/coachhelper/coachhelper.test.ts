import { describe, expect, it } from "vitest";
import type { LogRow, Slot } from "../price/price";
import { createCoachService, helperDay, type Store } from "./coachhelper";
import type { CoachHelper } from "./parse";

const OK = JSON.stringify({ ResultCode: 1, ResultData: { GroupList: [], SingleList: [], TraitList_11: [], TraitList_8: [], TraitList_5: [{ id: 1, name: "강철몸", ratio: 0.5 }], updatedate: "2026-12-11 10:00:00" } });
const T0 = Date.parse("2026-12-11T03:00:00Z"); // 한국 12:00

function setup(body = OK, status = 200) {
  const rows = new Map<string, { data: CoachHelper; fetchedAt: Date }>();
  const logs: LogRow[] = [], stops: string[] = [];
  let slot: Slot = { nextAt: 0, day: "", n: 0, ver: 0 }, now = T0, calls = 0;
  const store: Store = {
    read: async (s, p) => rows.get(`${s}.${p}`) ?? null,
    write: async (s, p, data) => { rows.set(`${s}.${p}`, { data, fetchedAt: new Date(now) }); },
    stopReason: async () => stops[0] ?? null,
    setStop: async (r) => { stops.push(r); },
    lastFormatError: async () => null,
    log: async (e) => { logs.push(e); },
    slot: async () => slot,
    casSlot: async (ver, s) => (ver === slot.ver ? ((slot = { ...s, ver: ver + 1 }), true) : false),
  };
  const svc = createCoachService({ store, now: () => now, fetch: async () => { calls++; return new Response(body, { status }); } });
  return { svc, logs, stops, calls: () => calls, tick: (ms: number) => { now += ms; } };
}

describe("코치헬퍼 서비스", () => {
  it("받으면 캐시하고 같은 기준일에는 다시 묻지 않는다", async () => {
    const t = setup();
    expect((await t.svc.get(0, 25)).ok).toBe(true);
    t.tick(5000);
    expect((await t.svc.get(0, 25)).ok).toBe(true);
    expect(t.calls()).toBe(1);
    expect(t.logs[0]).toMatchObject({ result: "ok", spid: 0 });
  });
  it("차례가 아니면 받는 중", async () => {
    const t = setup();
    await t.svc.get(0, 25);
    expect(await t.svc.get(0, 14)).toMatchObject({ ok: false, wait: true });
  });
  it("차단이면 전역 중지를 켜고 지어내지 않는다", async () => {
    const t = setup("", 403);
    expect(await t.svc.get(0, 25)).toMatchObject({ ok: false, reason: "넥슨 코치헬퍼를 불러오지 못했어요." });
    expect(t.stops).toHaveLength(1);
    t.tick(5000);
    await t.svc.get(0, 14);
    expect(t.calls()).toBe(1);
  });
  it("리다이렉트는 전역 중지 없이 format으로 남긴다", async () => {
    const t = setup("", 302);
    expect((await t.svc.get(0, 25)).ok).toBe(false);
    expect(t.stops).toHaveLength(0);
    expect(t.logs[0].result).toBe("format");
  });
  it("형식이 다르면 format 로그만 남긴다", async () => {
    const t = setup("<html>점검</html>");
    expect((await t.svc.get(0, 25)).ok).toBe(false);
    expect(t.logs[0].result).toBe("format");
    expect(t.stops).toHaveLength(0);
  });
  it("기준일은 한국 10시에 바뀐다", () => {
    expect(helperDay(Date.parse("2026-12-11T00:59:00Z"))).toBe("2026-12-10");
    expect(helperDay(Date.parse("2026-12-11T01:00:00Z"))).toBe("2026-12-11");
  });
});
