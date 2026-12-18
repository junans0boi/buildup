import type { Db } from "../datacenter/collect";
import { ORIGIN, TIMEOUT_MS, USER_AGENT } from "../datacenter/collect";
import { parseRankPage, type RankPage } from "./parse";
import { pgStore as rankStore, step, TTL_MS, type StepDeps, type StepStore } from "./rank";

// 홈 랭킹 카드: 넥슨 공식 랭킹 첫 쪽(20줄)을 모드마다 1시간에 한 번만 받는다(랭킹이 1시간마다 갱신).
// 구단주 등급 검색(./rank.ts)과 같은 차례·하루 상한·중지·로그를 쓴다. 저장은 api_cache(하루 보관, 실패하면 지난 값을 보여 준다).

export type RankMode = "1vs1" | "manager";
export const RANK_MODES: RankMode[] = ["1vs1", "manager"];

export interface TopStore extends StepStore {
  readTop(mode: RankMode): Promise<{ page: RankPage; fetchedAt: Date } | undefined>;
  writeTop(mode: RankMode, page: RankPage): Promise<void>;
}
export type TopResult = { ok: true; page: RankPage; fetchedAt: Date; stale?: true } | { ok: false; wait?: true };

export const topRequest = (mode: RankMode): [string, RequestInit] => [`${ORIGIN}/datacenter/rank_inner?rt=${mode}&n4seasonno=0&n4pageno=1`, {
  method: "GET",
  redirect: "manual",
  signal: AbortSignal.timeout(TIMEOUT_MS),
  headers: { "User-Agent": USER_AGENT, "X-Requested-With": "XMLHttpRequest" },
}];

export function createTopService(d: StepDeps & { store: TopStore }) {
  const inflight = new Map<RankMode, Promise<TopResult>>();
  async function fetchTop(mode: RankMode, hit: { page: RankPage; fetchedAt: Date } | undefined): Promise<TopResult> {
    const r = await step(d, `랭킹 첫 쪽 ${mode}`, topRequest(mode), (x) => parseRankPage(x.body), (v) => `${v.rows.length}줄`);
    if (!("v" in r)) return hit ? { ok: true, ...hit, stale: true } : { ok: false, ...(!r.ok && r.wait ? { wait: true as const } : {}) };
    await d.store.writeTop(mode, r.v);
    return { ok: true, page: r.v, fetchedAt: new Date(d.now()) };
  }
  /** 1시간 안에 받은 값이면 그것, 아니면 차례가 될 때 한 번 묻는다. */
  async function get(mode: RankMode): Promise<TopResult> {
    const hit = await d.store.readTop(mode);
    if (hit && d.now() - hit.fetchedAt.getTime() < TTL_MS) return { ok: true, ...hit };
    let p = inflight.get(mode);
    if (!p) {
      p = fetchTop(mode, hit).finally(() => inflight.delete(mode));
      inflight.set(mode, p);
    }
    return p;
  }
  return { get };
}

const key = (mode: RankMode) => `v1:rank-top:${mode}`;

export function pgTopStore(db: Db): TopStore {
  const base = rankStore(db); // read·write(구단주 등급)는 여기서 쓰지 않는다
  return {
    ...base,
    async readTop(mode) {
      const r = (await db.query("select body, fetched_at from api_cache where cache_key = $1 and (expires_at is null or expires_at > now())", [key(mode)])).rows[0];
      return r ? { page: r.body as RankPage, fetchedAt: new Date(r.fetched_at as string) } : undefined;
    },
    async writeTop(mode, page) {
      await db.query(
        `insert into api_cache (cache_key, body, fetched_at, expires_at) values ($1, $2::jsonb, now(), now() + interval '1 day')
         on conflict (cache_key) do update set body = excluded.body, fetched_at = now(), expires_at = excluded.expires_at`,
        [key(mode), JSON.stringify(page)],
      );
    },
  };
}

/** 포메이션별 비율(많은 순, 상위 n개). 퍼센트는 반올림. */
export function formationShare(formations: (string | null)[], n = 5) {
  const known = formations.filter((f): f is string => !!f);
  const m = new Map<string, number>();
  for (const f of known) m.set(f, (m.get(f) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([name, c]) => ({ name, pct: Math.round((c / known.length) * 100) }));
}
