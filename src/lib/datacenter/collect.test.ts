import { describe, expect, it } from "vitest";
import { STAT_NAMES } from "../ovr";
import { collect, createRequester, probe, StopError, USER_AGENT, type Db, type Deps } from "./collect";

const ABILITY = STAT_NAMES.map((n) => `<li><span>${n}</span><span>80</span></li>`).join("");
const INFO = (spid: number) => `<div class="_area_player_ability"></div>DataCenter.GetPlayerAbility(${spid}, 1);<span class="player">케인 <strong>0</strong>`;

/** 가짜 시계·fetch. 응답은 respond가 정한다. 보낸 요청과 그때 시각을 남긴다. */
function fake(respond: (url: string, init: RequestInit) => [number, string]) {
  let t = 0;
  const calls: { url: string; init: RequestInit; at: number }[] = [];
  const deps: Deps = {
    now: () => t,
    sleep: async (ms) => void (t += ms),
    fetch: async (url, init) => {
      calls.push({ url, init, at: t });
      t += 100; // 응답 시간
      const [status, body] = respond(url, init);
      return new Response(body, { status });
    },
  };
  return { deps, calls };
}

function fakeDb(ranToday = false) {
  const saved: unknown[][] = [];
  const logs: unknown[][] = [];
  const db: Db = {
    async query(text, values = []) {
      if (text.includes("from collect_log")) return { rows: ranToday ? [{ "?column?": 1 }] : [] };
      if (text.startsWith("insert into datacenter_player")) saved.push(values);
      if (text.startsWith("insert into collect_log")) logs.push(values);
      return { rows: [] };
    },
  };
  return { db, saved, logs };
}

describe("createRequester", () => {
  it("요청 사이를 최소 3초 띄우고, 사이트 이름을 밝힌 User-Agent를 보낸다", async () => {
    const { deps, calls } = fake(() => [200, ABILITY]);
    const req = createRequester(deps, { gapMs: 10 }); // 3초보다 짧게 줘도 3초로 올린다
    for (const s of [1, 2, 3]) await req.postAbility(s);
    expect(calls[1].at - calls[0].at).toBeGreaterThanOrEqual(3000);
    expect(calls[2].at - calls[1].at).toBeGreaterThanOrEqual(3000);
    expect((calls[0].init.headers as Record<string, string>)["User-Agent"]).toBe(USER_AGENT);
    expect(calls[0].init.redirect).toBe("manual");
    expect(calls[0].init.body).toMatch(/^spid=1&n1Strong=1&n1Grow=0&n4TeamColorId=0&n4TeamColorLv=0&n4TeamColorId_Enhance=0&n4TeamColorLv_Enhance=0&n4TeamColorId_Feature=0&n1Change=0&strPlayerImg=&rd=/);
  });
  it("상한을 넘으면 보내지 않고 멈춘다", async () => {
    const { deps, calls } = fake(() => [200, ABILITY]);
    const req = createRequester(deps, { maxRequests: 2 });
    await req.postAbility(1);
    await req.postAbility(2);
    await expect(req.postAbility(3)).rejects.toThrow(StopError);
    expect(calls).toHaveLength(2);
  });
});

describe("collect", () => {
  it("대상마다 POST 1회로 능력치를 저장하고 collect_log에 ok를 남긴다", async () => {
    const { deps, calls } = fake(() => [200, ABILITY]);
    const { db, saved, logs } = fakeDb();
    const r = await collect(createRequester(deps), db, [11, 22]);
    expect(r).toEqual({ saved: 2, requests: 2, stopped: null, skippedToday: false });
    expect(calls.every((c) => c.url.endsWith("/datacenter/PlayerAbility"))).toBe(true);
    expect(saved.map((v) => v[0])).toEqual([11, 22]);
    expect(JSON.parse(saved[0][1] as string)["속력"]).toBe(80);
    expect(logs).toEqual([["datacenter", 2, "ok", null]]);
  });
  it("오늘 이미 돌았으면 요청을 하나도 보내지 않는다", async () => {
    const { deps, calls } = fake(() => [200, ABILITY]);
    const { db, logs } = fakeDb(true);
    const r = await collect(createRequester(deps), db, [11]);
    expect(r.skippedToday).toBe(true);
    expect(calls).toHaveLength(0);
    expect(logs).toHaveLength(0);
  });
  it.each([
    [403, ABILITY, "403"],
    [429, ABILITY, "429"],
    [200, "<div>captcha</div>", "캡차"],
    [200, "<div>바뀐 형식</div>", "번 나옵니다"],
  ])("%i 응답이면 즉시 멈추고 다음 요청을 보내지 않는다", async (status, body, why) => {
    let n = 0;
    const { deps, calls } = fake(() => (n++ === 1 ? [status, body] : [200, ABILITY]));
    const { db, saved, logs } = fakeDb();
    const r = await collect(createRequester(deps), db, [11, 22, 33]);
    expect(calls).toHaveLength(2); // 재시도·다음 선수 없음
    expect(saved).toHaveLength(1); // 멈추기 전에 받은 것은 남는다
    expect(r.stopped).toMatch(why);
    expect(logs[0].slice(0, 3)).toEqual(["datacenter", 1, "error"]);
  });
});

describe("probe", () => {
  it("spid마다 PlayerInfo GET, PlayerAbility POST 원본을 저장한다", async () => {
    const { deps, calls } = fake((url) => (url.includes("PlayerInfo") ? [200, INFO(866202126)] : [200, "<li>조각</li>"]));
    const files: Record<string, string> = {};
    const out = await probe(createRequester(deps), [866202126], async (f, b) => void (files[f] = b));
    expect(calls.map((c) => c.init.method)).toEqual(["GET", "POST"]);
    expect(calls[0].url).toBe("https://fconline.nexon.com/DataCenter/PlayerInfo?spid=866202126&n1Strong=1");
    expect(Object.keys(files)).toEqual(["PlayerInfo-866202126.html", "PlayerAbility-866202126.html"]);
    expect(out.map((f) => [f.status, f.problem])).toEqual([[200, null], [200, null]]);
    expect(out[1].bytes).toBe(Buffer.byteLength("<li>조각</li>"));
  });
  it("막히면 그 응답까지 저장하고 멈춘다", async () => {
    const { deps, calls } = fake(() => [403, "denied"]);
    const files: string[] = [];
    const out = await probe(createRequester(deps), [1, 2], async (f) => void files.push(f));
    expect(calls).toHaveLength(1);
    expect(files).toEqual(["PlayerInfo-1.html"]);
    expect(out[0].problem).toMatch("403");
  });
  it("spid는 1~3개만", async () => {
    const { deps } = fake(() => [200, ""]);
    await expect(probe(createRequester(deps), [1, 2, 3, 4], async () => {})).rejects.toThrow();
  });
});
