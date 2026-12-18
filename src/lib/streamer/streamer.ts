import type { Db } from "../datacenter/collect";
import { DIVISIONS } from "../record/division";
import type { RankResult } from "../rank/rank";

// 스트리머 랭킹(db/migrations/240_streamer.sql). 화면은 official_rank 캐시만 읽고, 넥슨에는 refreshStreamers(하루 1회 스크립트)만 묻는다.

export const PLATFORMS = { soop: "SOOP", chzzk: "치지직", youtube: "유튜브" } as const;
export type Platform = keyof typeof PLATFORMS;

export interface StreamerRow {
  name: string;
  platform: Platform;
  channel: string | null;
  nickname: string;
  /** 아래는 official_rank 캐시. 한 번도 못 받았으면 fetchedAt이 null. */
  division: number | null;
  rank: number | null;
  points: number | null;
  manager: boolean;
  fetchedAt: Date | null;
}
export type Standing = StreamerRow & { place: number };

// 공식 등급 순(슈퍼 챔피언스 0 ~ 유망주3 20). 감독모드 등급만 아는 사람은 그 뒤, 등급을 모르면 맨 뒤
const divisionOrder = (r: StreamerRow) =>
  r.division === null ? 1e4 : (DIVISIONS.findIndex(([d]) => d === r.division) + 1 || 999) + (r.manager ? 100 : 0);

/** 받은 적 있는 스트리머만, 공식 순위(1만 위 안) → 등급 → 이름 순으로 1등부터 매긴다. */
export function standings(rows: StreamerRow[]): Standing[] {
  return rows
    .filter((r) => r.fetchedAt)
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || divisionOrder(a) - divisionOrder(b) || a.name.localeCompare(b.name, "ko"))
    .map((r, i) => ({ ...r, place: i + 1 }));
}

/** 켜 둔 스트리머 전부와 그 구단주명의 등급 캐시. official_rank 키는 rankKey와 같게 소문자. */
export async function listStreamers(db: Db): Promise<StreamerRow[]> {
  const r = await db.query(
    `select s.name, s.platform, s.channel, s.nickname, o.division, o.rank, o.points, o.manager, o.fetched_at
     from streamer s left join official_rank o on o.nickname = lower(btrim(s.nickname))
     where s.active`,
  );
  type Raw = { name: string; platform: Platform; channel: string | null; nickname: string; division: unknown; rank: unknown; points: unknown; manager: unknown; fetched_at: string | Date | null };
  return (r.rows as Raw[]).map((x) => ({
    name: x.name, platform: x.platform, channel: x.channel, nickname: x.nickname,
    division: x.division === null ? null : Number(x.division),
    rank: x.rank === null ? null : Number(x.rank),
    points: x.points === null ? null : Number(x.points),
    manager: Boolean(x.manager),
    fetchedAt: x.fetched_at ? new Date(x.fetched_at) : null,
  }));
}

/** 이 시간보다 오래된 캐시만 다시 묻는다(하루 1회 실행 기준). */
export const STALE_MS = 20 * 3600_000;
const WAIT_MS = 2500;
const MAX_WAITS = 120;

export interface RefreshDeps {
  /** 갱신할 구단주명, 오래된 것부터. */
  due: (staleBefore: Date, limit: number) => Promise<string[]>;
  get: (nickname: string) => Promise<RankResult>;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

/**
 * 오래된 스트리머 등급을 하나씩 다시 받는다. 차례가 아니면(wait) 기다렸다 다시 묻고,
 * 실패(하루 상한·차단·중지)면 그 자리에서 멈춘다. 다음 실행이 남은 사람부터 잇는다.
 */
export async function refreshStreamers(d: RefreshDeps, limit = 60): Promise<{ done: number; stopped?: string }> {
  const names = await d.due(new Date(d.now() - STALE_MS), limit);
  let done = 0;
  for (const n of names) {
    let r = await d.get(n);
    for (let i = 0; !r.ok && r.wait && i < MAX_WAITS; i++) {
      await d.sleep(WAIT_MS);
      r = await d.get(n);
    }
    if (!r.ok) return { done, stopped: r.reason };
    done++;
  }
  return { done };
}

export const dueQuery = (db: Db) => async (staleBefore: Date, limit: number) =>
  (await db.query(
    `select s.nickname from streamer s left join official_rank o on o.nickname = lower(btrim(s.nickname))
     where s.active and (o.fetched_at is null or o.fetched_at < $1)
     order by o.fetched_at nulls first, s.id limit $2`,
    [staleBefore, limit],
  )).rows.map((x) => x.nickname as string);
