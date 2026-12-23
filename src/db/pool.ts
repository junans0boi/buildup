import pg from "pg";

export function createPool(opts: Omit<pg.PoolConfig, "connectionString"> = {}) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL이 설정되지 않았습니다. .env.example을 참고하세요.");
  return new pg.Pool({ connectionString: url, ...opts });
}

const g = globalThis as { __buildupPool?: pg.Pool };
/** 요청마다 만들고 닫지 않고 서버 전체가 함께 쓰는 풀. 로그인 세션처럼 거의 모든 요청에서 쓰는 곳에 쓴다. */
// 방문자 요청은 연결 10개를 나눠 쓰고, 무거운 쿼리는 5초에 끊는다(DB 연결 100개를 다른 앱과 같이 씀)
export const sharedPool = () => (g.__buildupPool ??= createPool({ max: 10, statement_timeout: 5000, idle_in_transaction_session_timeout: 10000, connectionTimeoutMillis: 10000 }));
