import { headers } from "next/headers";

/** 넥슨·데이터센터 하루 상한(모두가 나눠 씀)을 한 사람이 다 쓰지 못하게, IP마다 1분·하루 횟수를 센다. */
// shortcut: 한 서버·한 프로세스 메모리라 재시작하면 0부터, 서버를 여러 대로 늘리면 DB나 Redis로 옮긴다
export const LIMITS = {
  record: { minute: 20, day: 100 }, // 전적 화면(한 번에 넥슨 여러 번, 넥슨 하루 1,000회를 모두가 나눠 씀)
  nexon: { minute: 10, day: 60 }, // 최근 스쿼드 불러오기, 구단 추가·새로 받기
  price: { minute: 60, day: Infinity }, // 시세 묻기(화면이 2.5초마다 다시 물음)
  priceFetch: { minute: Infinity, day: 100 }, // 그중 데이터센터에서 새로 받은 개수(하루 500회를 모두가 나눠 씀)
  rank: { minute: 30, day: 200 }, // 공식 랭킹(2.5초마다 다시 물음)
  coach: { minute: 30, day: 120 }, // 코치헬퍼(데이터센터 순번을 시세와 같이 씀)
  any: { minute: 300, day: Infinity }, // 모든 요청(스크립트 연타 막기)
} as const;
export type LimitKind = keyof typeof LIMITS;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
type Win = { n: number; reset: number };
const g = globalThis as { __buildupRate?: Map<string, Win> };
const wins = (g.__buildupRate ??= new Map());

/** 창 안에서 n만큼 더하고, 더한 뒤 합이 limit 이하면 true. */
function bump(key: string, limit: number, ms: number, now: number, n = 1): boolean {
  if (limit === Infinity) return true;
  let w = wins.get(key);
  if (!w || now >= w.reset) {
    if (wins.size > 50_000) for (const [k, v] of wins) if (now >= v.reset) wins.delete(k);
    if (wins.size > 200_000) wins.clear(); // IP를 계속 바꿔 메모리를 채우는 것 막기(그때는 셈이 0부터)
    w = { n: 0, reset: now + ms };
    wins.set(key, w);
  }
  w.n += n;
  return w.n <= limit;
}

/** 이번 요청을 허락하면 true. 1분·하루 둘 다 세고, 하나라도 넘으면 false. */
export function allow(ip: string, kind: LimitKind, now = Date.now()): boolean {
  const l = LIMITS[kind];
  const m = bump(`${kind}:m:${ip}`, l.minute, MINUTE, now);
  const d = bump(`${kind}:d:${ip}`, l.day, DAY, now);
  return m && d;
}

/** 다 쓴 다음에 센다(새로 받은 개수처럼 해 봐야 아는 것). */
export const spend = (ip: string, kind: LimitKind, n: number, now = Date.now()) => void bump(`${kind}:d:${ip}`, LIMITS[kind].day, DAY, now, n);
/** 하루 몫이 남았나. 세지 않는다. */
export function hasLeft(ip: string, kind: LimitKind, now = Date.now()): boolean {
  const w = wins.get(`${kind}:d:${ip}`);
  return !w || now >= w.reset || w.n < LIMITS[kind].day;
}

/** Caddy가 붙인 X-Forwarded-For의 마지막 값이 실제 접속 IP다(Caddy는 바깥에서 온 값을 믿지 않는다). */
export const ipOf = (xff: string | null) => xff?.split(",").pop()?.trim() || "local";

export const clientIp = async () => ipOf((await headers()).get("x-forwarded-for"));

/** 서버 액션·서버 화면에서: 넘었으면 true. */
export async function overLimit(kind: LimitKind): Promise<boolean> {
  return !allow(await clientIp(), kind);
}

export const LIMIT_MESSAGE = "요청이 너무 잦아요. 잠시 뒤 다시 해 주세요.";
