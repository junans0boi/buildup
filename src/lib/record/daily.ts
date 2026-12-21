import type { CacheDb } from "@/lib/nexon/cache";
import type { Played } from "./stats";

/** match_log 한 줄(270). at은 UTC 밀리초, gf·ga는 몰수 경기면 null. */
export interface LogRow {
  at: number;
  result: "승" | "무" | "패";
  gf: number | null;
  ga: number | null;
}

const KST = 9 * 3600_000;
const DAY = 86400_000;
/** 화면이 보여 주는 최대 일수. 저장은 하루 더(31일) 둔다. */
export const KEEP_DAYS = 30;
/** 3시간씩 8칸(한국 시각). */
export const BLOCKS = ["0–3", "3–6", "6–9", "9–12", "12–15", "15–18", "18–21", "21–24"] as const;
/** shortcut: 5판 미만 칸은 흐리게·요약에서 뺌. 비공식 임계치, 표본이 쌓이면 다시 본다. */
export const MIN_CELL = 5;

/** 넥슨 matchDate(시간대 없는 UTC, toKst와 같은 규칙)를 UTC 밀리초로. */
export const utcMs = (iso: string) => Date.parse(`${iso.slice(0, 19)}Z`);
/** 한국 날짜 번호(1970-01-01부터 며칠째). */
const kstDay = (at: number) => Math.floor((at + KST) / DAY);

/** 검색된 사람 쪽만 한 판 한 줄로. 몰수 경기는 골을 null로 둔다. */
export function logRows(played: Played[]) {
  return played.map((p) => {
    const real = p.me.endType === 0 && p.opp.endType === 0;
    return { matchId: p.match.id, at: utcMs(p.match.date), result: p.me.result, gf: real ? p.me.goals : null, ga: real ? p.opp.goals : null };
  });
}

export interface Cell { n: number; w: number }
const cell = (list: LogRow[]): Cell => ({ n: list.length, w: list.filter((r) => r.result === "승").length });
export const winRate = (c: Cell) => (c.n === 0 ? null : Math.round((c.w / c.n) * 100));

/**
 * 최근 days일(오늘 포함, 한국 날짜)을 날짜별·요일×시간대로 묶는다.
 * heat[요일 0=일][칸 0~7]. trend는 그날까지 7일 승률(그날 판이 있고 7일 합이 MIN_CELL판 이상일 때만).
 */
export function dailyStats(rows: LogRow[], days: number, now: number) {
  const today = kstDay(now);
  const list = rows.filter((r) => { const d = today - kstDay(r.at); return d >= 0 && d < days; });
  const byDay = Array.from({ length: days }, (_, i) => {
    const day = today - (days - 1) + i;
    const rs = list.filter((r) => kstDay(r.at) === day);
    const date = new Date(day * DAY);
    return {
      ago: days - 1 - i,
      month: date.getUTCMonth() + 1,
      date: date.getUTCDate(),
      dow: date.getUTCDay(),
      n: rs.length,
      w: rs.filter((r) => r.result === "승").length,
      d: rs.filter((r) => r.result === "무").length,
      l: rs.filter((r) => r.result === "패").length,
      gd: rs.reduce((a, r) => a + (r.gf ?? 0) - (r.ga ?? 0), 0),
    };
  });
  const trend = byDay.map((x, i) => {
    if (x.n === 0) return null;
    const win = byDay.slice(Math.max(0, i - 6), i + 1);
    const n = win.reduce((a, y) => a + y.n, 0);
    return n < MIN_CELL ? null : Math.round((win.reduce((a, y) => a + y.w, 0) / n) * 100);
  });
  const at = (r: LogRow) => new Date(r.at + KST);
  const dowOf = (r: LogRow) => at(r).getUTCDay();
  const blockOf = (r: LogRow) => Math.floor(at(r).getUTCHours() / 3);
  const heat = Array.from({ length: 7 }, (_, dow) => BLOCKS.map((_, b) => cell(list.filter((r) => dowOf(r) === dow && blockOf(r) === b))));
  const rowSum = Array.from({ length: 7 }, (_, dow) => cell(list.filter((r) => dowOf(r) === dow)));
  const colSum = BLOCKS.map((_, b) => cell(list.filter((r) => blockOf(r) === b)));

  const enough = heat.flatMap((row, dow) => row.map((c, block) => ({ dow, block, ...c, rate: winRate(c) as number }))).filter((c) => c.n >= MIN_CELL);
  const byRate = [...enough].sort((a, b) => b.rate - a.rate || b.n - a.n);
  return {
    total: cell(list),
    recordedDays: byDay.filter((x) => x.n > 0).length,
    byDay,
    trend,
    heat,
    rowSum,
    colSum,
    best: byRate[0] ?? null,
    worst: byRate.length > 1 ? byRate[byRate.length - 1] : null,
    busy: [...enough].sort((a, b) => b.n - a.n)[0] ?? null,
  };
}
export type DailyStats = ReturnType<typeof dailyStats>;

/**
 * 이번 검색에서 받은 판을 쌓고(같은 판은 한 줄), 31일 지난 줄을 지운 뒤 이 사람·종류의 최근 31일을 읽는다.
 * 넥슨 요청은 없다. 테이블이 아직 없거나 DB가 실패해도 전적 화면은 떠야 하므로 빈 목록으로 돌려준다.
 */
export async function syncMatchLog(db: CacheDb, ouid: string, type: number, played: Played[]): Promise<LogRow[]> {
  try {
    const rows = logRows(played);
    if (rows.length > 0) {
      await db.query(
        `insert into match_log (ouid, match_type, played_at, match_id, result, goals_for, goals_against)
         select $1::varchar, $2::smallint, * from unnest($3::timestamptz[], $4::text[], $5::text[], $6::int[], $7::int[])
         on conflict do nothing`,
        [ouid, type, rows.map((r) => new Date(r.at).toISOString()), rows.map((r) => r.matchId), rows.map((r) => r.result), rows.map((r) => r.gf), rows.map((r) => r.ga)],
      );
    }
    await db.query("delete from match_log where played_at < now() - interval '31 days'");
    const read = await db.query(
      "select played_at, result, goals_for, goals_against from match_log where ouid = $1 and match_type = $2 and played_at > now() - interval '31 days'",
      [ouid, type],
    );
    return read.rows.map((r) => ({ at: (r.played_at as Date).getTime(), result: r.result as LogRow["result"], gf: r.goals_for as number | null, ga: r.goals_against as number | null }));
  } catch (e) {
    console.error("match_log 실패", e);
    return [];
  }
}
