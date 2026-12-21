import { describe, expect, it } from "vitest";
import { dailyStats, utcMs, type LogRow } from "./daily";

// 지금 = 한국 2026-12-21(월) 12:00
const NOW = utcMs("2026-12-21T03:00:00");
const row = (iso: string, result: LogRow["result"], gf: number | null = 1, ga: number | null = 0): LogRow => ({ at: utcMs(iso), result, gf, ga });

describe("dailyStats", () => {
  it("UTC를 한국 날짜·요일·시간대로 나눈다", () => {
    // UTC 12-20 23:54 = 한국 12-21(월) 08:54 → 오늘, 월요일 6–9시 칸
    const s = dailyStats([row("2026-12-20T23:54:00", "승")], 30, NOW);
    expect(s.byDay.at(-1)).toMatchObject({ ago: 0, month: 12, date: 21, dow: 1, n: 1, w: 1 });
    expect(s.heat[1][2]).toEqual({ n: 1, w: 1 });
    expect(s.byDay).toHaveLength(30);
  });

  it("한국 자정 경계: UTC 15:00 직전은 그날, 직후는 다음 날 0–3시", () => {
    const s = dailyStats([row("2026-12-19T14:59:00", "패", 0, 1), row("2026-12-19T15:00:00", "무", 1, 1)], 30, NOW);
    const sat = s.byDay.find((d) => d.date === 19)!;
    const sun = s.byDay.find((d) => d.date === 20)!;
    expect([sat.dow, sat.n, sat.l, sat.gd]).toEqual([6, 1, 1, -1]);
    expect([sun.dow, sun.n, sun.d]).toEqual([0, 1, 1]);
    expect(s.heat[6][7]).toEqual({ n: 1, w: 0 }); // 토 21–24시
    expect(s.heat[0][0]).toEqual({ n: 1, w: 0 }); // 일 0–3시
  });

  it("기간 밖·미래 판은 빼고, 몰수(골 null)는 득실에서 뺀다", () => {
    const rows = [row("2026-12-15T03:00:00", "승"), row("2026-12-14T03:00:00", "승"), row("2026-12-22T03:00:00", "승"), row("2026-12-21T01:00:00", "승", null, null)];
    const s = dailyStats(rows, 7, NOW);
    expect(s.total).toEqual({ n: 2, w: 2 });
    expect(s.recordedDays).toBe(2);
    expect(s.byDay.at(-1)!.gd).toBe(0);
  });

  it("5판 이상 칸만 잘 될 때·조심할 때·많이 할 때로 고르고, 7일 승률은 5판부터", () => {
    const mon20 = (r: LogRow["result"], m: number) => row(`2026-12-21T11:${String(m).padStart(2, "0")}:00`, r); // 한국 월 20시
    const sun14 = (r: LogRow["result"], m: number) => row(`2026-12-20T05:${String(m).padStart(2, "0")}:00`, r); // 한국 일 14시
    const rows = [
      ...["승", "승", "승", "승", "패", "패"].map((r, i) => mon20(r as LogRow["result"], i)),
      ...["패", "패", "패", "패", "승"].map((r, i) => sun14(r as LogRow["result"], i)),
      row("2026-12-21T00:00:00", "승"), // 한국 월 9시, 1판 → 요약에서 뺌
    ];
    const s = dailyStats(rows, 30, NOW);
    expect(s.best).toMatchObject({ dow: 1, block: 6, n: 6, rate: 67 });
    expect(s.worst).toMatchObject({ dow: 0, block: 4, n: 5, rate: 20 });
    expect(s.busy).toMatchObject({ dow: 1, block: 6 });
    expect(s.trend.at(-2)).toBe(20); // 일요일까지 5판
    expect(s.trend.at(-1)).toBe(50); // 12판 중 6승
    expect(s.trend.slice(0, -2).every((x) => x === null)).toBe(true);
  });
});
