import { describe, expect, it } from "vitest";
import type { LogRow, Slot } from "../price/price";
import { readFileSync } from "node:fs";
import type { TopRow } from "../rank/parse";
import { channelOf, createCreatorService, LIST_TTL_MS, nextSearch, normName, parseCreatorRank, parseToken, type CreatorList, type CreatorStore, type Person } from "./nexon";

// 메인이 2026-12-18 확인한 응답 모양(실제 응답 표본은 아직 없음)
const item = (o: Record<string, unknown> = {}) => ({
  rank: "1", name: "싸커러리", imageUrl: "https://ssl.nexon.com/s2/game/fo4/obt/curation/creator/profile/C005.png",
  tierimg: "https://ssl.nexon.com/s2/game/fo4/obt/rank/large/update_2026/ico_rank3.png", elo: 2750.71, winRate: 0.5432,
  channel: 1, isLive: true, liveUrl: "https://play.sooplive.com/billowman", ...o,
});
const reply = (list: unknown[]) => JSON.stringify({ ResultCode: 1, ResultMsg: "", Data: { tab: 2, liveCount: 1, listRank: list } });

describe("parse", () => {
  it("토큰은 input 속성 순서와 상관없이", () => {
    expect(parseToken('<form><input type="hidden" value="abc-1" name="__RequestVerificationToken" /></form>')).toBe("abc-1");
    expect(() => parseToken("<html></html>")).toThrow("토큰");
  });
  it("인플루언서 줄", () => {
    expect(parseCreatorRank(reply([item(), item({ rank: "2", imageUrl: "https://x/P010.png", tierimg: "", channel: 2, isLive: false, liveUrl: "javascript:x" })]))).toEqual([
      { key: "C005", rank: 1, name: "싸커러리", img: "https://ssl.nexon.com/s2/game/fo4/obt/curation/creator/profile/C005.png", division: 1100, elo: 2750.71, winRate: 0.5432, platform: "soop", live: true, liveUrl: "https://play.sooplive.com/billowman" },
      { key: "P010", rank: 2, name: "싸커러리", img: "https://x/P010.png", division: null, elo: 2750.71, winRate: 0.5432, platform: "chzzk", live: false, liveUrl: null },
    ]);
    expect(() => parseCreatorRank("<html>")).toThrow("JSON");
    expect(() => parseCreatorRank(JSON.stringify({ ResultCode: -1 }))).toThrow("ResultCode");
    expect(() => parseCreatorRank(reply([item({ imageUrl: null })]))).toThrow("사진");
    // 등급 없는 사람은 순위·점수가 '-'로 와서 빠진다(형식 오류 아님)
    expect(parseCreatorRank(reply([item(), item({ rank: "-", imageUrl: "https://x/P023.png", elo: "-", winRate: "-" })]))).toHaveLength(1);
  });
  it("방송국 주소", () => {
    expect(channelOf("https://play.sooplive.com/billowman")).toBe("https://ch.sooplive.co.kr/billowman");
    expect(channelOf("https://play.sooplive.co.kr/billowman/290000000")).toBe("https://ch.sooplive.co.kr/billowman");
    expect(channelOf(`https://chzzk.naver.com/live/${"a1".repeat(16)}`)).toBe(`https://chzzk.naver.com/${"a1".repeat(16)}`);
    expect(channelOf("https://youtube.com/x")).toBeNull();
    expect(channelOf(null)).toBeNull();
  });
  it("이름 맞추기", () => {
    expect(normName("SOOP장츄르")).toBe(normName("장츄르"));
    expect(normName("카민.")).toBe("카민");
    expect(normName("BJ 으-네")).toBe("으네");
  });
});

describe("nextSearch", () => {
  const rows = (...pts: number[]) => pts.map((points, i): TopRow => ({ rank: i + 1, nickname: `n${points}`, division: null, points, winRate: null, formation: null }));
  it("같은 점수(±0.02)면 가장 가까운 구단주", () => {
    expect(nextSearch({ lo: 1, hi: 500 }, 2750.71, rows(2751, 2750.72, 2750.70, 2749))).toEqual({ nickname: "n2750.72" });
  });
  it("더 높으면 앞쪽, 낮으면 뒤쪽", () => {
    expect(nextSearch({ lo: 1, hi: 500 }, 3000, rows(2800, 2790))).toEqual({ lo: 1, hi: 249 });
    expect(nextSearch({ lo: 1, hi: 500 }, 2000, rows(2800, 2790))).toEqual({ lo: 251, hi: 500 });
  });
  it("범위 안인데 없거나 다 좁혔으면 못 찾음", () => {
    expect(nextSearch({ lo: 1, hi: 500 }, 2795, rows(2800, 2790))).toEqual({ missed: true });
    expect(nextSearch({ lo: 500, hi: 500 }, 1000, rows(2800, 2790))).toEqual({ missed: true });
  });
});

function setup(post: () => string = () => reply([item()]), page = "") {
  let clock = Date.UTC(2026, 11, 18, 6);
  let cache: { list: CreatorList; fetchedAt: Date } | undefined;
  const sent: { url: string; init: RequestInit }[] = [], logs: LogRow[] = [];
  let slot: Slot = { nextAt: 0, day: "", n: 0, ver: 0 };
  const store: CreatorStore = {
    readList: async () => cache,
    writeList: async (list) => void (cache = { list, fetchedAt: new Date(clock) }),
    stopReason: async () => null, setStop: async () => {}, lastFormatError: async () => null,
    log: async (e) => void logs.push(e),
    slot: async () => ({ ...slot }),
    casSlot: async (ver, s) => (ver === slot.ver ? ((slot = { ...s, ver: ver + 1 }), true) : false),
  };
  const svc = createCreatorService({
    store, now: () => clock, sleep: async (ms) => void (clock += ms),
    fetch: async (url, init) => {
      sent.push({ url, init });
      if (url.includes("rank_inner")) return new Response(page);
      return url.endsWith("/main/index")
        ? new Response('<input name="__RequestVerificationToken" type="hidden" value="tok" />', { headers: [["Set-Cookie", "__RequestVerificationToken=ck; path=/; HttpOnly"], ["Set-Cookie", "PCID=1; path=/"]] })
        : new Response(post());
    },
  });
  return { svc, sent, advance: (ms: number) => void (clock += ms), used: (n: number) => void (slot = { ...slot, day: "2026-12-18", n }) };
}

describe("인플루언서 랭킹 받기", () => {
  it("토큰·쿠키를 받아 두 탭을 묻고, 30분 동안은 캐시", async () => {
    const t = setup();
    const r = await t.svc.get();
    expect(r).toMatchObject({ ok: true, list: { creator: [{ key: "C005" }], pro: [{ key: "C005" }] } });
    expect(t.sent.map((x) => x.url)).toEqual(["https://fconline.nexon.com/main/index", "https://fconline.nexon.com/Main/GetSideCreatorRank", "https://fconline.nexon.com/Main/GetSideCreatorRank"]);
    expect(t.sent[1].init.body).toBe("tab=2&__RequestVerificationToken=tok");
    expect(t.sent[2].init.body).toBe("tab=1&__RequestVerificationToken=tok");
    expect((t.sent[1].init.headers as Record<string, string>).Cookie).toBe("__RequestVerificationToken=ck; PCID=1");
    t.advance(LIST_TTL_MS - 10_000);
    expect(await t.svc.get()).not.toHaveProperty("stale");
    expect(t.sent).toHaveLength(3);
  });

  it("30분 지나면 지난 값을 바로 주고(due), 새로 받다 실패하면 지난 값", async () => {
    let body = reply([item()]);
    const t = setup(() => body);
    await t.svc.get();
    t.advance(LIST_TTL_MS + 1);
    expect(await t.svc.get()).toMatchObject({ ok: true, stale: true, due: true });
    expect(t.sent).toHaveLength(3);
    body = "<html>점검</html>";
    expect(await t.svc.refresh()).toMatchObject({ ok: true, stale: true, list: { creator: [{ key: "C005" }] } });
  });
});

describe("닉네임 찾기 한 걸음", () => {
  const PAGE1 = readFileSync(new URL("../rank/testdata/rank_inner-page1.html", import.meta.url), "utf8");
  it("닉네임 모르는 사람의 가운데 쪽을 묻고 범위를 저장, 오늘 많이 썼으면 쉰다", async () => {
    // 첫 쪽 표본의 점수보다 낮은 점수 → 뒤쪽으로 좁힌다
    const list: CreatorList = { creator: [parseCreatorRank(reply([item({ elo: 1 })]))[0]], pro: [] };
    const saved: unknown[] = [];
    const people = { read: async () => new Map<string, Person>([["C005", { nickname: null, channel: null, search: null, missedAt: null }]]), saveSearch: async (_k: string, r: unknown) => void saved.push(r) };
    const s = setup(undefined, PAGE1);
    expect(await s.svc.findStep(people, list)).toBe("좁힘");
    expect(s.sent.at(-1)!.url).toContain("n4pageno=250");
    expect(saved).toEqual([{ lo: 251, hi: 500 }]);
    s.used(300);
    expect(await s.svc.findStep(people, list)).toBe("오늘 몫 다 씀");
  });
});
