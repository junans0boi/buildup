import type { Db } from "../datacenter/collect";
import { ORIGIN, TIMEOUT_MS, USER_AGENT } from "../datacenter/collect";
import { FormatError } from "../datacenter/parse";
import { DAILY_CAP, kstDay } from "../price/price";
import { DIVISIONS } from "../record/division";
import { parseRankPage, type TopRow } from "../rank/parse";
import { pgStore as rankStore, step, type RankResult, type StepDeps, type StepStore } from "../rank/rank";

// 홈 스트리머 탭: 넥슨 메인의 '인플루언서 랭킹'(크리에이터·프로게이머 각 30명, 2026-12-18 확인).
// 메인 GET으로 위조 방지 토큰·쿠키를 받고 POST /Main/GetSideCreatorRank(tab=2 크리에이터, 1 프로게이머)를 보낸다 → 요청 3번.
// 구단주 등급 검색(src/lib/rank)과 같은 차례·하루 상한·중지·형식 쉼·로그를 쓰고, 30분 캐시(api_cache), 실패하면 지난 값.
// 넥슨이 게임 닉네임은 주지 않아, creator 표(db/migrations/260_creator.sql)에 사람별(사진 파일 이름 C005) 닉네임·방송국을 둔다.

export const LIST_TTL_MS = 30 * 60_000; // 한 번에 3회 요청, 30분이면 하루 최대 144회(시세 몫 지키기)
export const PLATFORMS = { soop: "SOOP", chzzk: "치지직" } as const;
export type Platform = keyof typeof PLATFORMS;
export const TABS = { creator: 2, pro: 1 } as const;
export type Tab = keyof typeof TABS;

export interface Creator {
  key: string; // 사진 파일 이름(C005). 사람별 고정 키
  rank: number;
  name: string;
  img: string | null;
  division: number | null;
  elo: number; // 공식 1vs1 랭킹 점수와 같다(소수 둘째 자리 반올림 차이)
  winRate: number; // 0~1
  platform: Platform | null;
  live: boolean;
  liveUrl: string | null;
}
export type CreatorList = Record<Tab, Creator[]>;

const https = (v: unknown) => (typeof v === "string" && /^https:\/\/[^\s"<>]+$/.test(v) ? v : null);

/** 메인 HTML의 __RequestVerificationToken 값. */
export function parseToken(html: string): string {
  const tag = html.match(/<input[^>]*name="__RequestVerificationToken"[^>]*>/)?.[0];
  const v = tag?.match(/value="([^"]+)"/)?.[1];
  if (!v) throw new FormatError("메인에 위조 방지 토큰이 없음");
  return v;
}

/** GetSideCreatorRank 응답. */
export function parseCreatorRank(body: string): Creator[] {
  let j: { ResultCode?: unknown; Data?: { listRank?: unknown } };
  try {
    j = JSON.parse(body);
  } catch {
    throw new FormatError("인플루언서 랭킹이 JSON이 아님");
  }
  if (j.ResultCode !== 1 || !Array.isArray(j.Data?.listRank)) throw new FormatError("인플루언서 랭킹 ResultCode·listRank가 없음");
  return (j.Data.listRank as Record<string, unknown>[]).flatMap((x): Creator[] => {
    const img = https(x.imageUrl);
    const key = img?.match(/\/([A-Za-z0-9_-]+)\.(?:png|jpe?g|gif|webp)(?:\?|$)/)?.[1];
    if (!key || typeof x.name !== "string") throw new FormatError("인플루언서 줄에 사진·이름이 없음");
    const rank = Number(x.rank), elo = Number(x.elo), winRate = Number(x.winRate);
    // 이번 시즌 공식경기를 안 한 사람은 순위·점수가 '-'로 온다(2026-12-18 프로게이머 Clutch). 형식 오류가 아니라 목록에서 뺀다.
    if (!(rank >= 1) || !Number.isFinite(elo) || !Number.isFinite(winRate)) return [];
    const n = String(x.tierimg ?? "").match(/ico_rank(\d+)(?:_m)?\.png/)?.[1];
    return [{
      key, rank, name: x.name, img, elo, winRate,
      division: n === undefined ? null : (DIVISIONS[Number(n)]?.[0] ?? null),
      platform: x.channel === 1 ? "soop" : x.channel === 2 ? "chzzk" : null,
      live: x.isLive === true,
      liveUrl: x.isLive === true ? https(x.liveUrl) : null,
    }];
  });
}

/** 방송 중 주소 → 꺼져 있을 때도 쓰는 방송국 주소. 모르는 형식이면 null. */
export function channelOf(liveUrl: string | null): string | null {
  const soop = liveUrl?.match(/^https:\/\/play\.sooplive\.(?:com|co\.kr)\/([A-Za-z0-9_]+)/)?.[1];
  if (soop) return `https://ch.sooplive.co.kr/${soop}`;
  const chzzk = liveUrl?.match(/^https:\/\/chzzk\.naver\.com\/live\/([0-9a-f]{32})/)?.[1];
  return chzzk ? `https://chzzk.naver.com/${chzzk}` : null;
}

/** 스트리머 이름 맞추기: 소문자, 기호와 'soop'·'bj' 빼기. */
export const normName = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").replace(/soop|bj/g, "");

/** 공식 1vs1 랭킹 쪽 수(20줄씩, 1만 위까지). */
export const LAST_PAGE = 500;
export type Search = { lo: number; hi: number };
/**
 * 점수(내림차순) 쪽 이분 탐색 한 걸음. 그 쪽에 같은 점수(±0.02)가 있으면 그 구단주,
 * 점수가 그 쪽 범위 안인데 없거나 범위를 다 좁혔으면 missed(1만 위 밖 등).
 */
export function nextSearch(s: Search, elo: number, rows: TopRow[]): { nickname: string } | { missed: true } | Search {
  const near = rows.filter((r) => Math.abs(r.points - elo) <= 0.02 + 1e-9).sort((a, b) => Math.abs(a.points - elo) - Math.abs(b.points - elo))[0];
  if (near) return { nickname: near.nickname };
  const mid = midOf(s);
  const next = elo > rows[0].points ? { lo: s.lo, hi: mid - 1 } : elo < rows[rows.length - 1].points ? { lo: mid + 1, hi: s.hi } : null;
  return next && next.lo <= next.hi ? next : { missed: true };
}
export const midOf = (s: Search) => Math.floor((s.lo + s.hi) / 2);

const req = (url: string, init: RequestInit = {}): [string, RequestInit] =>
  [url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS), ...init, headers: { "User-Agent": USER_AGENT, ...init.headers } }];
export const mainRequest = () => req(`${ORIGIN}/main/index`);
export const listRequest = (tab: number, token: string, cookie: string) => req(`${ORIGIN}/Main/GetSideCreatorRank`, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest", Referer: `${ORIGIN}/main/index`, Cookie: cookie },
  body: new URLSearchParams({ tab: String(tab), __RequestVerificationToken: token }).toString(),
});
export const pageRequest = (page: number) => req(`${ORIGIN}/datacenter/rank_inner?rt=1vs1&n4seasonno=0&n4pageno=${page}`, { headers: { "X-Requested-With": "XMLHttpRequest" } });

export interface CreatorStore extends StepStore {
  readList(): Promise<{ list: CreatorList; fetchedAt: Date } | undefined>;
  writeList(list: CreatorList): Promise<void>;
}
export interface Deps extends StepDeps { store: CreatorStore; sleep: (ms: number) => Promise<void> }
export type ListResult = { ok: true; list: CreatorList; fetchedAt: Date; stale?: true } | { ok: false; wait?: true };

/** 차례가 아니면 조금 기다렸다 다시(요청 사이 2초). 그래도 안 되면 wait로 끝. */
async function stepWait<T>(d: Deps, label: string, request: [string, RequestInit], read: (r: { body: string }) => T, detail: (v: T) => string): Promise<{ v: T } | RankResult> {
  for (let i = 0; ; i++) {
    const r = await step(d, label, request, read, detail);
    if ("v" in r || r.ok || !r.wait || i >= 4) return r;
    await d.sleep(2100);
  }
}

export function createCreatorService(d: Deps) {
  let inflight: Promise<ListResult> | null = null;

  async function fetchList(hit: { list: CreatorList; fetchedAt: Date } | undefined): Promise<ListResult> {
    const fail = (r: RankResult): ListResult => (hit ? { ok: true, ...hit, stale: true } : { ok: false, ...(!r.ok && r.wait ? { wait: true as const } : {}) });
    let cookie = "";
    const withJar: Deps = { ...d, fetch: async (url, init) => {
      const res = await d.fetch(url, init);
      const c = res.headers.getSetCookie?.() ?? [];
      if (c.length) cookie = c.map((x) => x.split(";")[0]).join("; ");
      return res;
    } };
    const t = await stepWait(withJar, "인플루언서 토큰", mainRequest(), (x) => parseToken(x.body), () => "있음");
    if (!("v" in t)) return fail(t);
    const list = {} as CreatorList;
    for (const tab of Object.keys(TABS) as Tab[]) {
      const r = await stepWait(d, `인플루언서 랭킹 ${tab}`, listRequest(TABS[tab], t.v, cookie), (x) => parseCreatorRank(x.body), (v) => `${v.length}명`);
      if (!("v" in r)) return fail(r);
      list[tab] = r.v;
    }
    await d.store.writeList(list);
    return { ok: true, list, fetchedAt: new Date(d.now()) };
  }

  /** 30분 안이면 캐시. 아니면 fresh: false일 때 지난 값을 바로 주고(stale), true면 받아 온다. 같은 때 요청은 한 번만. */
  async function get(): Promise<ListResult & { due?: true }> {
    const hit = await d.store.readList();
    if (hit && d.now() - hit.fetchedAt.getTime() < LIST_TTL_MS) return { ok: true, ...hit };
    if (hit) return { ok: true, ...hit, stale: true, due: true };
    return refresh();
  }
  function refresh(): Promise<ListResult> {
    return (inflight ??= (async () => fetchList(await d.store.readList()))().finally(() => (inflight = null)));
  }

  /** 닉네임 모르는 사람 한 명의 이분 탐색 한 걸음. 오늘 요청이 많이 쓰였으면(시세 몫을 남긴다) 쉰다. */
  async function findStep(db: PeopleDb, list: CreatorList): Promise<string> {
    const s = await d.store.slot();
    if ((s.day === kstDay(d.now()) ? s.n : 0) >= DAILY_CAP * 0.6) return "오늘 몫 다 씀";
    const all = [...list.creator, ...list.pro];
    const people = await db.read(all.map((c) => c.key));
    const dayAgo = d.now() - 86400_000;
    const c = all.find((x) => { const p = people.get(x.key); return p && !p.nickname && (!p.missedAt || p.missedAt.getTime() < dayAgo); });
    if (!c) return "찾을 사람 없음";
    const cur = people.get(c.key)!.search ?? { lo: 1, hi: LAST_PAGE };
    const r = await stepWait(d, "인플루언서 닉네임 찾기", pageRequest(midOf(cur)), (x) => parseRankPage(x.body), (v) => `${v.rows.length}줄`);
    if (!("v" in r)) return "요청 못 함";
    const n = nextSearch(cur, c.elo, r.v.rows);
    await db.saveSearch(c.key, n);
    return "nickname" in n ? "찾음" : "missed" in n ? "못 찾음" : "좁힘";
  }

  return { get, refresh, findStep };
}

export function pgCreatorStore(db: Db): CreatorStore {
  const base = rankStore(db); // read·write(구단주 등급)는 여기서 쓰지 않는다
  const key = "v1:creator-rank";
  return {
    ...base,
    async readList() {
      const r = (await db.query("select body, fetched_at from api_cache where cache_key = $1 and (expires_at is null or expires_at > now())", [key])).rows[0];
      return r ? { list: r.body as CreatorList, fetchedAt: new Date(r.fetched_at as string) } : undefined;
    },
    async writeList(list) {
      await db.query(
        `insert into api_cache (cache_key, body, fetched_at, expires_at) values ($1, $2::jsonb, now(), now() + interval '1 day')
         on conflict (cache_key) do update set body = excluded.body, fetched_at = now(), expires_at = excluded.expires_at`,
        [key, JSON.stringify(list)],
      );
      await pgPeople(db).sync(list);
    },
  };
}

export interface Person { nickname: string | null; channel: string | null; search: Search | null; missedAt: Date | null }
export interface PeopleDb {
  read(keys: string[]): Promise<Map<string, Person>>;
  saveSearch(key: string, r: ReturnType<typeof nextSearch>): Promise<void>;
}

/** creator 표(사람별 닉네임·방송국). */
export function pgPeople(db: Db): PeopleDb & { sync(list: CreatorList): Promise<void> } {
  return {
    async read(keys) {
      const r = await db.query("select ckey, nickname, channel, search_lo, search_hi, missed_at from creator where ckey = any($1)", [keys]);
      return new Map(r.rows.map((x) => [x.ckey as string, {
        nickname: x.nickname as string | null,
        channel: x.channel as string | null,
        search: x.search_lo === null ? null : { lo: Number(x.search_lo), hi: Number(x.search_hi) },
        missedAt: x.missed_at ? new Date(x.missed_at as string) : null,
      }]));
    },
    async saveSearch(key, r) {
      if ("nickname" in r) await db.query("update creator set nickname = $2, search_lo = null, search_hi = null, missed_at = null, updated_at = now() where ckey = $1", [key, r.nickname]);
      else if ("missed" in r) await db.query("update creator set search_lo = null, search_hi = null, missed_at = now(), updated_at = now() where ckey = $1", [key]);
      else await db.query("update creator set search_lo = $2, search_hi = $3, updated_at = now() where ckey = $1", [key, r.lo, r.hi]);
    },
    /** 새로 보인 사람을 넣고(이름이 같은 streamer 줄이 있으면 그 닉네임·방송국), 방송 중이면 방송국 주소를 고친다. */
    async sync(list) {
      const known = (await db.query("select name, channel, nickname from streamer where active")).rows as { name: string; channel: string | null; nickname: string }[];
      const byName = new Map(known.map((s) => [normName(s.name), s]));
      const all = [...new Map([...list.creator, ...list.pro].map((c) => [c.key, c])).values()];
      const m = all.map((c) => byName.get(normName(c.name)));
      await db.query(
        `insert into creator (ckey, name, platform, channel, nickname)
         select * from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[])
         on conflict (ckey) do update set name = excluded.name, platform = coalesce(excluded.platform, creator.platform),
           channel = coalesce(excluded.channel, creator.channel), nickname = coalesce(creator.nickname, excluded.nickname), updated_at = now()`,
        [all.map((c) => c.key), all.map((c) => c.name), all.map((c) => c.platform), all.map((c, i) => channelOf(c.liveUrl) ?? m[i]?.channel ?? null), all.map((_, i) => m[i]?.nickname ?? null)],
      );
    },
  };
}
