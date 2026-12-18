import { describe, expect, it } from "vitest";
import type { RankResult } from "../rank/rank";
import { refreshStreamers, standings, type StreamerRow } from "./streamer";

const at = new Date("2026-12-18T00:00:00Z");
const row = (name: string, o: Partial<StreamerRow>): StreamerRow =>
  ({ name, platform: "soop", channel: null, nickname: name, division: null, rank: null, points: null, manager: false, fetchedAt: at, ...o });

describe("standings", () => {
  it("순위 → 공식 등급 → 감독모드 등급 → 모름, 받은 적 없는 사람은 뺀다", () => {
    const list = standings([
      row("모름", {}),
      row("감독", { division: 800, manager: true }),
      row("챌린저", { division: 1100 }),
      row("안받음", { fetchedAt: null, rank: 1 }),
      row("2위", { rank: 2, division: 800 }),
      row("1위", { rank: 1, division: 800 }),
      row("마스터", { division: 1700 }),
    ]);
    expect(list.map((r) => r.name)).toEqual(["1위", "2위", "챌린저", "마스터", "감독", "모름"]);
    expect(list.map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("refreshStreamers", () => {
  const ok: RankResult = { ok: true, ranked: false };
  const run = (replies: Record<string, RankResult[]>) => {
    const asked: string[] = [];
    let slept = 0;
    const p = refreshStreamers({
      due: async () => Object.keys(replies),
      get: async (n) => (asked.push(n), replies[n].shift()!),
      now: () => at.getTime(),
      sleep: async () => void slept++,
    });
    return p.then((r) => ({ ...r, asked, slept }));
  };

  it("차례가 아니면 기다렸다 다시 묻는다", async () => {
    const r = await run({ a: [{ ok: false, reason: "받는 중", wait: true }, ok], b: [ok] });
    expect(r).toEqual({ done: 2, asked: ["a", "a", "b"], slept: 1 });
  });

  it("실패하면 남은 사람은 묻지 않고 멈춘다", async () => {
    const r = await run({ a: [ok], b: [{ ok: false, reason: "상한" }], c: [ok] });
    expect(r).toEqual({ done: 1, stopped: "상한", asked: ["a", "b"], slept: 0 });
  });
});
