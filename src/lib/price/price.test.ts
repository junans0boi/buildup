import { describe, expect, it } from "vitest";
import { KANE_216_3, RONALDO_ICONTM_BOUND_9 } from "./fixtures";
import { createPriceService, DAILY_CAP, GAP_MS, kstDay, type LogRow, type Slot, type Store } from "./price";

const OK = '<img alt="1,000"><script>{"value": ["900", "950"], "time": ["12.08", "12.09"]}</script>';

/** 메모리 DB와 가짜 fetch. */
function setup(reply: (n: number) => { status: number; body: string } | Error = () => ({ status: 200, body: OK }), bound: number[] = []) {
  let clock = Date.UTC(2026, 11, 10, 3);
  const cache = new Map<string, { price: number; fetchedAt: Date }>();
  const stops: string[] = [];
  const logs: LogRow[] = [];
  const sent: { url: string; at: number; body: string }[] = [];
  let slot: Slot = { nextAt: 0, day: "", n: 0, ver: 0 };
  const store: Store = {
    read: async (keys) => keys.flatMap(([spid, grade]) => { const c = cache.get(`${spid}.${grade}`); return c ? [{ spid, grade, ...c }] : []; }),
    write: async (spid, grade, price) => void cache.set(`${spid}.${grade}`, { price, fetchedAt: new Date(clock) }),
    untradable: async (spids) => new Set(spids.filter((s) => bound.includes(s))),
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
    expect(a).toMatchObject({ price: 1000 });
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0].url).toMatch(/\/datacenter\/PlayerPriceGraph$/);
    expect(t.sent[0].body).toBe("spid=866202126&n1strong=5");
    expect(await t.svc.getPrice(866202126, 5)).toMatchObject({ price: 1000 });
    expect(t.sent).toHaveLength(1);
    expect(t.logs).toEqual([expect.objectContaining({ spid: 866202126, status: 200, result: "ok" })]);
  });
  it("같은 날(한국 날짜)엔 다시 묻지 않고, 날이 바뀌면 다시 묻는다", async () => {
    const t = setup(); // 12-10 12:00 KST
    await t.svc.getPrice(1, 1);
    t.advance(11 * 3600_000 + 59 * 60_000); // 23:59 KST
    await t.svc.getPrice(1, 1);
    expect(t.sent).toHaveLength(1);
    t.advance(60_000); // 12-11 00:00 KST
    await t.svc.getPrice(1, 1);
    expect(t.sent).toHaveLength(2);
  });
  it("cached()는 신선한 캐시만 주고 묻지 않는다", async () => {
    const t = setup();
    await t.svc.getPrice(1, 1);
    expect([...(await t.svc.cached([[1, 1], [2, 1]])).keys()]).toEqual(["1.1"]);
    t.advance(24 * 3600_000);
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
  it("여러 장을 한 번에 물으면 캐시는 바로, 차례가 된 한 장만 보내고 나머지는 받는 중", async () => {
    const t = setup();
    await t.svc.getPrice(9, 1);
    t.advance(GAP_MS);
    const r = await t.svc.getPrices([[9, 1], [1, 1], [2, 1], [3, 1]]);
    expect(r.get("9.1")).toMatchObject({ price: 1000 });
    expect(r.get("1.1")).toMatchObject({ price: 1000 });
    expect(r.get("2.1")).toMatchObject({ price: null, wait: true });
    expect(r.get("3.1")).toMatchObject({ price: null, wait: true });
    expect(t.sent).toHaveLength(2);
  });
  it("간격이 지나면 다시 물을 때 다음 한 장을 보낸다(서버는 기다리지 않는다)", async () => {
    const t = setup();
    await t.svc.getPrices([[1, 1], [2, 1]]);
    t.advance(GAP_MS - 1);
    expect(await t.svc.getPrice(2, 1)).toMatchObject({ wait: true });
    t.advance(1);
    expect(await t.svc.getPrice(2, 1)).toMatchObject({ price: 1000 });
    const at = t.sent.map((s) => s.at);
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(GAP_MS);
  });
  it("동시에 다른 카드를 물어도 간격 안에서는 한 장만 보낸다", async () => {
    const t = setup();
    const rs = await Promise.all([t.svc.getPrice(1, 1), t.svc.getPrice(2, 1), t.svc.getPrice(3, 1)]);
    expect(rs.filter((r) => r.price !== null)).toHaveLength(1);
    expect(t.sent).toHaveLength(1);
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
  it("상한에 닿으면 뒤 카드도 묻지 않고 같은 답", async () => {
    const t = setup();
    t.setSlot({ day: kstDay(Date.UTC(2026, 11, 10, 3)), n: DAILY_CAP });
    const r = await t.svc.getPrices([[1, 1], [2, 1]]);
    expect(r.get("2.1")).toMatchObject({ reason: expect.stringContaining("상한") });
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

describe("거래 제한·거래 없음", () => {
  it("거래 제한 카드는 묻지 않고 시세 없음", async () => {
    const t = setup(() => ({ status: 200, body: RONALDO_ICONTM_BOUND_9 }), [110037576]);
    expect(await t.svc.getPrice(110037576, 9)).toMatchObject({ price: null, reason: expect.stringContaining("거래할 수 없는") });
    expect(t.sent).toHaveLength(0);
  });
  it("30일 넘게 값이 그대로면 거래 없음으로 받아 두고 그날은 다시 묻지 않는다", async () => {
    const t = setup(() => ({ status: 200, body: KANE_216_3 }));
    expect(await t.svc.getPrice(216202126, 3)).toMatchObject({ price: null, reason: expect.stringContaining("거래 없음") });
    expect(t.cache.get("216202126.3")?.price).toBe(0);
    expect(t.logs[0].detail).toMatch(/44일 변동 없음/);
    t.advance(GAP_MS);
    expect(await t.svc.getPrice(216202126, 3)).toMatchObject({ price: null, reason: expect.stringContaining("거래 없음") });
    expect(t.sent).toHaveLength(1);
  });
  it("값이 움직이는 카드는 그대로 현재가", async () => {
    const t = setup(() => ({ status: 200, body: RONALDO_ICONTM_BOUND_9 }));
    expect(await t.svc.getPrice(110037576, 9)).toMatchObject({ price: 72400 });
  });
});
