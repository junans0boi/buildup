import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const BASE_URL = "https://open.api.nexon.com";

export class NexonApiError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string) {
    super(message);
    this.name = "NexonApiError";
  }
}
export class DailyLimitError extends NexonApiError {
  constructor(limit: number) {
    super(`일일 호출 한도(${limit})에 도달했습니다. 내일 다시 실행하세요.`, undefined, "DAILY_LIMIT");
    this.name = "DailyLimitError";
  }
}

/** 날짜별 호출 횟수 저장소. 프로세스를 다시 띄워도 한도가 이어지도록 파일에 둔다. */
export interface UsageStore {
  get(day: string): number;
  set(day: string, count: number): void;
}
export const memoryStore = (): UsageStore => {
  const m = new Map<string, number>();
  return { get: (d) => m.get(d) ?? 0, set: (d, c) => void m.set(d, c) };
};
export const fileStore = (path: string): UsageStore => ({
  get(day) {
    try {
      const j = JSON.parse(readFileSync(path, "utf8")) as { day?: string; count?: number };
      return j.day === day ? (j.count ?? 0) : 0;
    } catch {
      return 0;
    }
  },
  set(day, count) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify({ day, count }));
  },
});

export interface ClientOptions {
  /** 없으면 NEXON_API_KEY 환경 변수. 키는 코드·저장소에 넣지 않는다. */
  apiKey?: string;
  /** 요청 사이 최소 간격(ms). 개발 키 5건/초 한도 아래로 기본 250ms. */
  minIntervalMs?: number;
  /** 하루 최대 호출 수. 개발 키 1,000건/일. 서비스 키로 바꿀 때 올린다. */
  dailyLimit?: number;
  /** 429·5xx 재시도 횟수 */
  maxRetries?: number;
  fetchImpl?: typeof fetch;
  store?: UsageStore;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
}

// shortcut: 일일 한도 기준일은 한국 시간(KST) 자정으로 가정했다. 넥슨 공식 초기화 시각을 확인하면 맞춘다.
const kstDay = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

export function createNexonClient(opts: ClientOptions = {}) {
  const {
    minIntervalMs = 250,
    dailyLimit = 1000,
    maxRetries = 3,
    fetchImpl = fetch,
    store = memoryStore(),
    now = () => new Date(),
    sleep = (ms) => new Promise<void>((r) => setTimeout(r, ms)),
  } = opts;
  const apiKey = opts.apiKey ?? process.env.NEXON_API_KEY;

  let last = 0;
  // 호출이 겹쳐도 간격을 지키도록 한 줄로 세운다.
  let queue: Promise<unknown> = Promise.resolve();

  async function once<T>(path: string, params: Record<string, string> | undefined, needKey: boolean): Promise<T> {
    const day = kstDay(now());
    const used = store.get(day);
    if (used >= dailyLimit) throw new DailyLimitError(dailyLimit);
    if (needKey && !apiKey) throw new NexonApiError("NEXON_API_KEY가 설정되지 않았습니다.", undefined, "NO_KEY");

    const wait = last + minIntervalMs - now().getTime();
    if (wait > 0) await sleep(wait);
    last = now().getTime();
    store.set(day, used + 1);

    const url = new URL(path, BASE_URL);
    for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, v);
    const res = await fetchImpl(url, { headers: apiKey ? { "x-nxopen-api-key": apiKey } : {} });
    if (!res.ok) {
      let code: string | undefined;
      try {
        code = ((await res.json()) as { error?: { name?: string } }).error?.name;
      } catch {
        /* 본문이 JSON이 아니면 상태 코드만 쓴다 */
      }
      throw new NexonApiError(`Open API ${res.status} ${path}${code ? ` (${code})` : ""}`, res.status, code);
    }
    return (await res.json()) as T;
  }

  function get<T>(path: string, params?: Record<string, string>, needKey = true): Promise<T> {
    const run = async (): Promise<T> => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await once<T>(path, params, needKey);
        } catch (e) {
          const retryable = e instanceof NexonApiError && (e.status === 429 || (e.status ?? 0) >= 500);
          if (!retryable || attempt >= maxRetries) throw e;
          await sleep(1000 * 2 ** attempt); // 1초, 2초, 4초
        }
      }
    };
    const p = queue.then(run, run);
    queue = p.catch(() => undefined);
    return p;
  }

  return {
    get,
    /** 정적 메타 JSON (/static/fconline/meta/{name}.json). 키 없이도 받을 수 있는지는 실제 호출로 확인한다. */
    meta: <T>(name: string) => get<T>(`/static/fconline/meta/${name}.json`, undefined, false),
    usedToday: () => store.get(kstDay(now())),
  };
}
export type NexonClient = ReturnType<typeof createNexonClient>;
