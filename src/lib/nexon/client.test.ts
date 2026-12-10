import { describe, expect, it, vi } from "vitest";
import { createNexonClient, DailyLimitError, memoryStore, NexonApiError } from "./client";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fixed = (iso = "2026-12-10T03:00:00Z") => () => new Date(iso);

function setup(responses: Response[], over = {}) {
  const calls: { url: string; key: string | null }[] = [];
  let t = 0;
  const waits: number[] = [];
  const fetchImpl = vi.fn(async (url: URL | RequestInfo, init?: RequestInit) => {
    calls.push({ url: String(url), key: new Headers(init?.headers).get("x-nxopen-api-key") });
    return responses.shift() ?? json({ ok: true });
  }) as unknown as typeof fetch;
  const client = createNexonClient({
    apiKey: "test-key",
    fetchImpl,
    store: memoryStore(),
    now: () => new Date(Date.UTC(2026, 11, 10, 3, 0, 0) + t),
    sleep: async (ms) => void (waits.push(ms), (t += ms)),
    ...over,
  });
  return { client, calls, waits };
}

describe("Nexon client", () => {
  it("키를 헤더로 보내고 쿼리를 붙인다", async () => {
    const { client, calls } = setup([json({ ouid: "x" })]);
    expect(await client.get("/fconline/v1/id", { nickname: "a b" })).toEqual({ ouid: "x" });
    expect(calls[0].key).toBe("test-key");
    expect(calls[0].url).toContain("nickname=a+b");
  });

  it("키가 필요한 호출에 키가 없으면 요청 없이 실패한다", async () => {
    const { client, calls } = setup([], { apiKey: "" });
    await expect(client.get("/fconline/v1/id")).rejects.toMatchObject({ code: "NO_KEY" });
    expect(calls).toHaveLength(0);
  });

  it("정적 메타는 키가 없어도 요청한다", async () => {
    const { client, calls } = setup([json([])], { apiKey: "" });
    await client.meta("class");
    expect(calls[0].url).toBe("https://open.api.nexon.com/static/fconline/meta/class.json");
    expect(calls[0].key).toBeNull();
  });

  it("연속 호출 사이에 최소 간격을 둔다", async () => {
    const { client, waits } = setup([], { minIntervalMs: 250 });
    await Promise.all([client.get("/a"), client.get("/b"), client.get("/c")]);
    expect(waits.filter((w) => w > 0 && w <= 250)).toHaveLength(2);
  });

  it("일일 한도를 넘기면 요청하지 않고 멈춘다", async () => {
    const { client, calls } = setup([], { dailyLimit: 2 });
    await client.get("/a");
    await client.get("/b");
    await expect(client.get("/c")).rejects.toBeInstanceOf(DailyLimitError);
    expect(calls).toHaveLength(2);
  });

  it("날짜(KST)가 바뀌면 횟수를 새로 센다", async () => {
    const store = memoryStore();
    store.set("2026-12-10", 5);
    const { client } = setup([], { store, dailyLimit: 5, now: fixed("2026-12-10T15:00:00Z") }); // KST 12-11 00:00
    await expect(client.get("/a")).resolves.toBeDefined();
  });

  it("429는 대기 후 재시도하고, 호출 수에 재시도도 센다", async () => {
    const { client, calls, waits } = setup([json({ error: { name: "OPENAPI00005" } }, 429), json({ ok: 1 })]);
    expect(await client.get("/a")).toEqual({ ok: 1 });
    expect(calls).toHaveLength(2);
    expect(waits).toContain(1000);
    expect(client.usedToday()).toBe(2);
  });

  it("재시도를 다 써도 429면 에러 코드와 함께 던진다", async () => {
    const bad = () => json({ error: { name: "OPENAPI00005" } }, 429);
    const { client, calls } = setup([bad(), bad(), bad(), bad()], { maxRetries: 3 });
    await expect(client.get("/a")).rejects.toMatchObject({ status: 429, code: "OPENAPI00005" });
    expect(calls).toHaveLength(4);
  });

  it("400대(429 제외) 오류는 재시도하지 않는다", async () => {
    const { client, calls } = setup([json({ error: { name: "OPENAPI00003" } }, 400)]);
    await expect(client.get("/a")).rejects.toBeInstanceOf(NexonApiError);
    expect(calls).toHaveLength(1);
  });
});
