import { describe, expect, it } from "vitest";
import { createPriceService, DAILY_CAP, GAP_MS, kstDay, MAX_WAIT_MS, TTL_MS, type LogRow, type Slot, type Store } from "./price";

const OK = '<img alt="1,000"><script>{"value": ["900", "950"], "time": ["12.08", "12.09"]}</script>';

/** 메모리 DB와 가짜 fetch. sleep은 시계를 앞으로 돌린다. */
function setup(reply: (n: number) => { status: number; body: string } | Error = () => ({ status: 200, body: OK })) {
  let clock = Date.UTC(2026, 11, 10, 3);
  const cache = new Map<string, { price: number; history: [string, number][] | null; fetchedAt: Date }>();
  const stops: string[] = [];
  const logs: LogRow[] = [];
  const sent: { url: string; at: number; body: string }[] = [];
  let slot: Slot = { nextAt: 0, day: "", n: 0, ver: 0 };
  const store: Store = {
    read: async (keys) => keys.flatMap(([spid, grade]) => { const c = cache.get(`${spid}.${grade}`); return c ? [{ spid, grade, ...c }] : []; }),
    write: async (spid, grade, price, history) => void cache.set(`${spid}.${grade}`, { price, history, fetchedAt: new Date(clock) }),
    stopReason: async () => stops[0] ?? null,
    setStop: async (r) => void stops.push(r),
    lastFormatError: async () => null,
    log: async (e) => void logs.push(e),
    slot: async () => ({ ...slot }),
    casSlot: async (ver, s) => (ver === slot.ver ? ((slot = { ...s, ver: ver + 1 }), true) : false),
  };
  const svc = createPriceService({
    store,
    now: () => clock,
    sleep: async (ms) => { clock += ms; },
    fetch: async (url, init) => {
      sent.push({ url, at: clock, body: String(init.body) });
      await Promise.resolve();
      const r = reply(sent.length);
      if (r instanceof Error) throw r;
      return new Response(r.body, { status: r.status });
    },
  });
  return { svc, cache, stops, logs, sent, advance: (ms: number) => { clock += ms; }, setSlot: (s: Partial<Slot>) => { slot = { ...slot, ...s }; } };
}

describe("getPrice 캐시", () => {
  it("처음엔 데이터센터에 묻고, 다음엔 캐시에서 준다", async () => {
    const t = setup();
    const a = await t.svc.getPrice(866202126, 5);
    expect(a).toMatchObject({ price: 1000, history: [["12.08", 900], ["12.09", 950]] });
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0].url).toMatch(/\/datacenter\/PlayerPriceGraph$/);
    expect(t.sent[0].body).toBe("spid=866202126&n1strong=5");
    expect(await t.svc.getPrice(866202126, 5)).toMatchObject({ price: 1000 });
    expect(t.sent).toHaveLength(1);
    expect(t.logs).toEqual([expect.objectContaining({ spid: 866202126, status: 200, result: "ok" })]);
  });
  it("TTL이 지나면 다시 묻는다", async () => {
    const t = setup();
    await t.svc.getPrice(1, 1);
    t.advance(TTL_MS - 1);
    await t.svc.getPrice(1, 1);
    expect(t.sent).toHaveLength(1);
    t.advance(2);
    await t.svc.getPrice(1, 1);
    expect(t.sent).toHaveLength(2);
  });
  it("cached()는 신선한 캐시만 주고 묻지 않는다", async () => {
    const t = setup();
    await t.svc.getPrice(1, 1);
    expect([...(await t.svc.cached([[1, 1], [2, 1]])).keys()]).toEqual(["1.1"]);
    t.advance(TTL_MS);
    expect((await t.svc.cached([[1, 1]])).size).toBe(0);
    expect(t.sent).toHaveLength(1);
  });
  it("잘못된 키는 묻지 않는다", async () => {
    const t = setup();
    expect(await t.svc.getPrice(1, 14)).toMatchObject({ price: null });
    expect(await t.svc.getPrice(-1, 1)).toMatchObject({ price: null });
    expect(t.sent).toHaveLength(0);
  });
  it("현재가가 없으면 캐시하지 않고 이유를 준다", async () => {
    const t = setup(() => ({ status: 200, body: '{"value": [], "time": []}' }));
    expect(await t.svc.getPrice(1, 1)).toEqual({ price: null, reason: expect.stringContaining("시세가 없") });
    expect(t.cache.size).toBe(0);
  });
});

describe("동시 요청", () => {
  it("같은 카드를 동시에 물으면 한 번만 보낸다", async () => {
    const t = setup();
    const rs = await Promise.all([t.svc.getPrice(1, 8), t.svc.getPrice(1, 8), t.svc.getPrice(1, 8)]);
    expect(rs.map((r) => r.price)).toEqual([1000, 1000, 1000]);
    expect(t.sent).toHaveLength(1);
  });
  it("다른 카드는 간격을 두고 차례로 보낸다", async () => {
    const t = setup();
    await Promise.all([t.svc.getPrice(1, 1), t.svc.getPrice(2, 1), t.svc.getPrice(3, 1)]);
    expect(t.sent).toHaveLength(3);
    const at = t.sent.map((s) => s.at).sort((a, b) => a - b);
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(GAP_MS);
    expect(at[2] - at[1]).toBeGreaterThanOrEqual(GAP_MS);
  });
});

describe("간격과 상한", () => {
  it("하루 상한에 닿으면 묻지 않는다", async () => {
    const t = setup();
    t.setSlot({ day: kstDay(Date.UTC(2026, 11, 10, 3)), n: DAILY_CAP });
    expect(await t.svc.getPrice(1, 1)).toMatchObject({ price: null, reason: expect.stringContaining("상한") });
    expect(t.sent).toHaveLength(0);
  });
  it("날짜가 바뀌면 다시 센다", async () => {
    const t = setup();
    t.setSlot({ day: "2026-12-09", n: DAILY_CAP });
    expect(await t.svc.getPrice(1, 1)).toMatchObject({ price: 1000 });
  });
  it("앞 요청이 너무 밀려 있으면 이번엔 묻지 않는다", async () => {
    const t = setup();
    t.setSlot({ nextAt: Date.UTC(2026, 11, 10, 3) + MAX_WAIT_MS + 1 });
    expect(await t.svc.getPrice(1, 1)).toMatchObject({ price: null, reason: expect.stringContaining("밀려") });
    expect(t.sent).toHaveLength(0);
  });
});

describe("차단", () => {
  it("403이면 전역 중지를 켜고, 이후 요청은 보내지 않는다", async () => {
    const t = setup(() => ({ status: 403, body: "Forbidden" }));
    expect(await t.svc.getPrice(1, 1)).toMatchObject({ price: null });
    expect(t.stops).toHaveLength(1);
    expect(t.stops[0]).toMatch(/403/);
    expect(t.logs[0]).toMatchObject({ result: "block", status: 403 });
    expect(await t.svc.getPrice(2, 1)).toMatchObject({ price: null, reason: expect.stringContaining("멈췄") });
    expect(t.sent).toHaveLength(1);
  });
  it("시간 초과도 전역 중지", async () => {
    const t = setup(() => Object.assign(new Error("timeout"), { name: "TimeoutError" }));
    await t.svc.getPrice(1, 1);
    expect(t.stops).toHaveLength(1);
    expect(t.logs[0]).toMatchObject({ result: "slow" });
  });
  it("형식 오류는 로그만 남기고 수집기 전역 중지는 켜지 않는다", async () => {
    const t = setup(() => ({ status: 200, body: "<div>모르는 형식</div>" }));
    expect(await t.svc.getPrice(1, 1)).toMatchObject({ price: null });
    expect(t.logs[0]).toMatchObject({ result: "format" });
    expect(t.stops).toHaveLength(0);
    expect(t.cache.size).toBe(0);
  });
});
