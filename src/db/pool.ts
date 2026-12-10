import pg from "pg";

export function createPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL이 설정되지 않았습니다. .env.example을 참고하세요.");
  return new pg.Pool({ connectionString: url });
}

const g = globalThis as { __buildupPool?: pg.Pool };
/** 요청마다 만들고 닫지 않고 서버 전체가 함께 쓰는 풀. 로그인 세션처럼 거의 모든 요청에서 쓰는 곳에 쓴다. */
export const sharedPool = () => (g.__buildupPool ??= createPool());
