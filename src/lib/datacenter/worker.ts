import { saveAbility, StopError, TIMEOUT_MS, type Db, type Requester } from "./collect";
import { blockReason, FormatError, parsePlayerAbility } from "./parse";

// 여러 기기 분산 수집(docs/distributed-collect.md). 기기마다 이 워커를 돌리고, A의 DB 하나를 큐로 함께 쓴다.
// SPEC 결정 6: 한 기기라도 막히면 전역 중지 플래그를 켜고 모든 기기가 멈춘다. 자동 재시도·우회 없음.

export const SOURCE = "datacenter";
export const DEFAULT_DAILY_CAP = 2000;
export const BATCH = 10;
/** 최근 3시즌(최신 연도 포함)을 "최신 시즌"으로 본다. */
export const RECENT_SEASONS = 3;
/** 카드 정보(출생·국적 등, 마이그레이션 200)가 비어 다시 받는 카드. 새 카드(0~2)와 팀컬러 대표 카드(3)를 다 받은 뒤에 돈다. */
export const DETAIL_PRIORITY = 4;
/** 이보다 오래 running이면 기기가 죽은 것으로 보고 다시 대기로 돌린다. */
export const STALE_MINUTES = 10;
/** 최근 SLOW_WINDOW건 중앙값의 SLOW_FACTOR배 이상이면 차단 조짐. 집 네트워크 흔들림에 멈추지 않게 SLOW_MIN_MS 아래는 보지 않는다. */
export const SLOW_WINDOW = 20;
export const SLOW_FACTOR = 5;
export const SLOW_MIN_MS = 2000;
const SLOW_MIN_SAMPLES = 5;
/** 한 건만 느린 건 집 Wi-Fi 흔들림일 때가 많다. 이 기기의 최근 SLOW_OF건 중 SLOW_HITS건이 느려야 멈춘다. */
export const SLOW_HITS = 2;
export const SLOW_OF = 3;

/** 파일 이름에 들어가므로 영문·숫자·-·_만. */
export function collectorName(raw: string | undefined): string {
  if (!raw || !/^[A-Za-z0-9_-]{1,32}$/.test(raw)) throw new Error("COLLECTOR_NAME 환경 변수에 기기 이름(영문·숫자·-·_, 32자 이하)을 넣으세요. 예: COLLECTOR_NAME=B-m1");
  return raw;
}

const KST_TODAY = "(now() at time zone 'Asia/Seoul')::date";

export const SQL = {
  seed: `
    with years as (select id, substring(name from '^(\\d\\d)')::int as y from meta_class),
         latest as (select max(y) as m from years),
         cards as (select spid from meta_player union select spid from ranker_stat)
    insert into datacenter_queue (spid, priority, status)
    select c.spid,
           case when exists (select 1 from ranker_stat r where r.spid = c.spid) then 0
                when y.y > (select m from latest) - ${RECENT_SEASONS} then 1 else 2 end,
           case when d.spid is not null then 'done' else 'pending' end
    from cards c
    left join years y on y.id = c.spid / 1000000
    left join datacenter_player d on d.spid = c.spid
    on conflict (spid) do update set priority = excluded.priority,
      status = case when excluded.status = 'done' then 'done' else datacenter_queue.status end`,
  // seed가 받은 카드를 done으로 되돌리므로 seed 다음에 돈다. 카드 정보(출생·국적 등)는 선수(pid = spid % 1000000)마다 한 장이면 되므로,
  // 받은 카드 중 nation_id가 하나도 없는 선수만 그 선수의 가장 큰 spid 한 장을 넣는다. 이미 대기·진행 중인 같은 선수 카드가 있으면 넣지 않는다.
  requeueDetails: `with pick as (
      select max(d.spid) as spid, d.spid % 1000000 as pid from datacenter_player d group by 2 having bool_and(d.nation_id is null))
    update datacenter_queue q set status = 'pending', priority = ${DETAIL_PRIORITY}, collector = null, attempted_at = null, error = null
    from pick
    where q.spid = pick.spid and q.status = 'done'
      and not exists (select 1 from datacenter_queue w where w.status in ('pending', 'running') and w.spid % 1000000 = pick.pid)`,
  requeueStale: `update datacenter_queue set status = 'pending', collector = null
    where status = 'running' and attempted_at < now() - interval '${STALE_MINUTES} minutes'`,
  claim: `update datacenter_queue set status = 'running', collector = $1, attempted_at = now(), error = null
    where spid in (select spid from datacenter_queue where status = 'pending' order by priority, spid limit $2 for update skip locked)
    returning spid, priority`,
  release: `update datacenter_queue set status = 'pending', collector = null
    where spid = any($1::int[]) and status = 'running' and collector = $2`,
  finish: `update datacenter_queue set status = $2, error = $3, attempted_at = now() where spid = $1`,
  activeStop: "select collector, reason, stopped_at from datacenter_stop where cleared_at is null order by stopped_at limit 1",
  setStop: "insert into datacenter_stop (collector, reason) values ($1, $2)",
  clearStop: "update datacenter_stop set cleared_at = now() where cleared_at is null returning id",
  log: "insert into datacenter_request_log (collector, spid, status, bytes, ms, result, detail) values ($1, $2, $3, $4, $5, $6, $7)",
  todayCount: `select count(*)::int as n from datacenter_request_log where collector = $1 and (at at time zone 'Asia/Seoul')::date = ${KST_TODAY}`,
  collectLog: "insert into collect_log (source, row_count, status, error, collector) values ($1, $2, $3, $4, $5)",
} as const;

/** 큐 채우기. 이미 받은 카드는 done. 다시 돌려도 진행 중·실패 상태는 건드리지 않고 우선순위만 고친다. 카드 정보가 없는 선수는 한 장씩 맨 뒤(DETAIL_PRIORITY)로 다시 넣는다. */
export async function seed(db: Db) {
  await db.query(SQL.seed);
  await db.query(SQL.requeueDetails);
  const { rows } = await db.query("select priority, status, count(*)::int as n from datacenter_queue group by 1, 2 order by 1, 2");
  return rows as { priority: number; status: string; n: number }[];
}

export async function activeStop(db: Db) {
  const { rows } = await db.query(SQL.activeStop);
  return (rows[0] as { collector: string; reason: string; stopped_at: Date } | undefined) ?? null;
}
export const clearStop = async (db: Db) => (await db.query(SQL.clearStop)).rows;

export async function todayCount(db: Db, name: string) {
  const { rows } = await db.query(SQL.todayCount, [name]);
  return Number(rows[0]?.n ?? 0);
}

/** 오래 멈춘 running을 대기로 돌린 뒤, 대기 중인 카드를 우선순위 순으로 n장 가져간다. 다른 기기와 겹치지 않는다(SKIP LOCKED). */
export async function claim(db: Db, name: string, n: number): Promise<number[]> {
  await db.query(SQL.requeueStale);
  const { rows } = await db.query(SQL.claim, [name, n]);
  return rows.sort((a, b) => Number(a.priority) - Number(b.priority) || Number(a.spid) - Number(b.spid)).map((r) => Number(r.spid));
}

export function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** 이번 응답 시간이 최근 기록에 비해 크게 느린가. */
export function isSlow(recent: number[], ms: number) {
  if (ms >= TIMEOUT_MS) return true;
  return recent.length >= SLOW_MIN_SAMPLES && ms >= SLOW_MIN_MS && ms >= SLOW_FACTOR * median(recent.slice(-SLOW_WINDOW));
}

export interface LogEntry { spid: number; status: number | null; bytes: number | null; ms: number | null; result: "ok" | "block" | "format" | "slow" | "error"; detail: string | null }

export interface WorkerOpts {
  db: Db;
  req: Requester;
  name: string;
  /** 오늘 이 기기가 더 보낼 수 있는 요청 수(하루 상한 − 오늘 보낸 수). */
  limit: number;
  /** 로컬 파일 로그에 한 줄 쓴다. */
  writeLine: (line: string) => Promise<void>;
}
export interface WorkerResult { saved: number; requests: number; stopped: string | null }

/**
 * 큐에서 BATCH장씩 가져와 카드마다 PlayerAbility POST 1회. 요청 전마다 전역 중지 플래그를 본다.
 * 차단·형식 오류·느려짐이면 플래그를 켜고 멈춘다. 받은 즉시 저장하므로 멈춰도 받은 것은 남는다.
 */
export async function runWorker({ db, req, name, limit, writeLine }: WorkerOpts): Promise<WorkerResult> {
  let saved = 0;
  let stopped: string | null = null;
  let held: number[] = [];
  const recent: number[] = [];
  const lastSlow: boolean[] = [];

  async function record(e: LogEntry) {
    await db.query(SQL.log, [name, e.spid, e.status, e.bytes, e.ms, e.result, e.detail]);
    await writeLine([new Date().toISOString(), name, e.spid, e.status ?? "-", e.bytes ?? "-", e.ms == null ? "-" : `${e.ms}ms`, e.result, e.detail ?? ""].join("\t"));
  }
  async function stopAll(reason: string) {
    await db.query(SQL.setStop, [name, reason]);
    stopped = `${reason} → 전역 중지 플래그를 켰습니다.`;
  }

  try {
    outer: while (req.count < limit) {
      held = await claim(db, name, Math.min(BATCH, limit - req.count));
      if (!held.length) break;
      while (held.length) {
        const flag = await activeStop(db);
        if (flag) {
          stopped = `중지 플래그(${flag.collector}: ${flag.reason})`;
          break outer;
        }
        const spid = held[0];
        let reply;
        try {
          reply = await req.postAbility(spid);
        } catch (e) {
          if (e instanceof StopError) throw e;
          const timeout = (e as Error).name === "TimeoutError";
          await record({ spid, status: null, bytes: null, ms: null, result: timeout ? "slow" : "error", detail: (e as Error).message });
          // 시간 초과는 차단 조짐이라 전체를 멈춘다. 이 기기의 네트워크 오류는 이 기기만 멈춘다.
          if (timeout) await stopAll(`spid ${spid}: ${TIMEOUT_MS / 1000}초 안에 응답 없음`);
          else stopped = `spid ${spid}: 요청 실패 ${(e as Error).message} (이 기기만 멈춤)`;
          break outer;
        }
        const { status, body, ms } = reply;
        const bytes = Buffer.byteLength(body);
        const block = blockReason(status, body);
        if (block) {
          await record({ spid, status, bytes, ms, result: "block", detail: block });
          await stopAll(`spid ${spid}: ${block}`);
          break outer;
        }
        try {
          await saveAbility(db, spid, parsePlayerAbility(body, spid));
        } catch (e) {
          if (!(e instanceof FormatError)) throw e;
          await record({ spid, status, bytes, ms, result: "format", detail: e.message });
          await db.query(SQL.finish, [spid, "failed", e.message]);
          held.shift();
          await stopAll(e.message);
          break outer;
        }
        await db.query(SQL.finish, [spid, "done", null]);
        held.shift();
        saved++;
        const slow = isSlow(recent, ms);
        await record({ spid, status, bytes, ms, result: slow ? "slow" : "ok", detail: slow ? `최근 중앙값 ${median(recent.slice(-SLOW_WINDOW))}ms` : null });
        lastSlow.push(slow);
        if (lastSlow.length > SLOW_OF) lastSlow.shift();
        if (lastSlow.filter(Boolean).length >= SLOW_HITS) {
          await stopAll(`spid ${spid}: 응답 ${ms}ms, 최근 ${SLOW_OF}건 중 ${SLOW_HITS}건이 중앙값의 ${SLOW_FACTOR}배 이상(차단 조짐)`);
          break outer;
        }
        if (!slow) recent.push(ms); // 튄 값은 중앙값 기준에 넣지 않는다
      }
    }
  } catch (e) {
    stopped = (e as Error).message;
  } finally {
    if (held.length) await db.query(SQL.release, [held, name]);
  }
  await db.query(SQL.collectLog, [SOURCE, saved, stopped ? "error" : "ok", stopped, name]);
  return { saved, requests: req.count, stopped };
}

/** --status 출력용. */
export async function status(db: Db) {
  const q = async (text: string) => (await db.query(text)).rows;
  return {
    stop: await activeStop(db),
    today: await q(`select collector, count(*)::int as requests, count(*) filter (where result = 'ok')::int as ok, max(at) as last_at
      from datacenter_request_log where (at at time zone 'Asia/Seoul')::date = ${KST_TODAY} group by 1 order by 1`),
    queue: await q("select status, count(*)::int as n from datacenter_queue group by 1 order by 1"),
    pendingByPriority: await q("select priority, count(*)::int as n from datacenter_queue where status = 'pending' group by 1 order by 1"),
    errors: await q("select at, collector, spid, status, result, detail from datacenter_request_log where result <> 'ok' order by at desc limit 5"),
  };
}
