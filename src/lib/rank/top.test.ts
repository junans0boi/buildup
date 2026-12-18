import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { LogRow, Slot } from "../price/price";
import type { RankPage } from "./parse";
import { TTL_MS } from "./rank";
import { createTopService, formationShare, type RankMode, type TopStore } from "./top";

const PAGE1 = readFileSync(new URL("./testdata/rank_inner-page1.html", import.meta.url), "utf8");

function setup(reply: () => { status: number; body: string } = () => ({ status: 200, body: PAGE1 })) {
  let clock = Date.UTC(2026, 11, 18, 6);
  const cache = new Map<RankMode, { page: RankPage; fetchedAt: Date }>();
  const logs: LogRow[] = [], sent: string[] = [];
  let slot: Slot = { nextAt: 0, day: "", n: 0, ver: 0 };
  const store: TopStore = {
    readTop: async (m) => cache.get(m),
    writeTop: async (m, page) => void cache.set(m, { page, fetchedAt: new Date(clock) }),
    stopReason: async () => null,
    setStop: async () => {},
    lastFormatError: async () => null,
    log: async (e) => void logs.push(e),
    slot: async () => ({ ...slot }),
    casSlot: async (ver, s) => (ver === slot.ver ? ((slot = { ...s, ver: ver + 1 }), true) : false),
  };
  const svc = createTopService({ store, now: () => clock, fetch: async (url) => (sent.push(url), new Response(reply().body, { status: reply().status })) });
  return { svc, sent, advance: (ms: number) => void (clock += ms) };
}

describe("랭킹 첫 쪽", () => {
  it("모드마다 1시간에 한 번만 묻는다", async () => {
    const t = setup();
    expect(await t.svc.get("1vs1")).toMatchObject({ ok: true, page: { rows: [{ rank: 1 }, { rank: 2 }] } });
    expect(t.sent).toEqual(["https://fconline.nexon.com/datacenter/rank_inner?rt=1vs1&n4seasonno=0&n4pageno=1"]);
    t.advance(TTL_MS - 1);
    await t.svc.get("1vs1");
    expect(t.sent).toHaveLength(1);
    t.advance(2);
    await t.svc.get("1vs1");
    expect(t.sent).toHaveLength(2);
  });
  it("다시 받다가 형식이 바뀌면 지난 값을 stale로 준다", async () => {
    let body = PAGE1;
    const t = setup(() => ({ status: 200, body }));
    await t.svc.get("manager");
    body = "<html>점검</html>";
    t.advance(TTL_MS + 1);
    expect(await t.svc.get("manager")).toMatchObject({ ok: true, stale: true, page: { rows: [{ rank: 1 }, { rank: 2 }] } });
  });
});

describe("formationShare", () => {
  it("모르는 포메이션은 빼고 많은 순 비율", () => {
    expect(formationShare(["4-2-3-1", "4-1-2-3", "4-2-3-1", null, "4-2-3-1"], 2)).toEqual([{ name: "4-2-3-1", pct: 75 }, { name: "4-1-2-3", pct: 25 }]);
  });
});
