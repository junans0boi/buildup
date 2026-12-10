import { describe, expect, it } from "vitest";
import { abilityHtml } from "./fixtures";
import { createRequester, probe, StopError, USER_AGENT, type Deps } from "./collect";

const ABILITY = abilityHtml(() => "80");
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

describe("createRequester", () => {
  it("요청 사이를 최소 3초 띄우고, 사이트 이름을 밝힌 User-Agent를 보낸다", async () => {
    const { deps, calls } = fake(() => [200, ABILITY]);
    const req = createRequester(deps, { gapMs: 10 }); // 3초보다 짧게 줘도 3초로 올린다
    for (const s of [1, 2, 3]) await req.postAbility(s);
    expect(calls[1].at - calls[0].at).toBeGreaterThanOrEqual(3000);
    expect(calls[2].at - calls[1].at).toBeGreaterThanOrEqual(3000);
    expect((calls[0].init.headers as Record<string, string>)["User-Agent"]).toBe(USER_AGENT);
    expect(calls[0].init.redirect).toBe("manual");
    expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
    expect(calls[0].init.body).toMatch(/^spid=1&n1Strong=1&n1Grow=0&n4TeamColorId=0&n4TeamColorLv=0&n4TeamColorId_Enhance=0&n4TeamColorLv_Enhance=0&n4TeamColorId_Feature=0&n1Change=0&strPlayerImg=&rd=/);
  });
  it("간격 대기를 뺀 응답 시간을 잰다", async () => {
    const { deps } = fake(() => [200, ABILITY]);
    const req = createRequester(deps);
    await req.postAbility(1);
    expect((await req.postAbility(2)).ms).toBe(100);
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
