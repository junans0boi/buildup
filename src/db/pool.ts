import pg from "pg";

export function createPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL이 설정되지 않았습니다. .env.example을 참고하세요.");
  return new pg.Pool({ connectionString: url });
}
