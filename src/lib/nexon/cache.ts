/** pg의 Pool·Client 둘 다 받는다. */
export interface CacheDb {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

/**
 * api_cache 테이블에 TTL로 저장해 두고 쓴다. ttlSec가 null이면 영구.
 * shortcut: 같은 키를 동시에 요청하면 두 번 호출한다(한 사용자 화면 단위라 무시). 트래픽이 늘면 키별 잠금을 건다.
 */
export async function cached<T>(db: CacheDb, key: string, ttlSec: number | null, load: () => Promise<T>): Promise<T> {
  const hit = await db.query("select body from api_cache where cache_key = $1 and (expires_at is null or expires_at > now())", [key]);
  if (hit.rows.length > 0) return hit.rows[0].body as T;
  const body = await load();
  await db.query(
    `insert into api_cache (cache_key, body, fetched_at, expires_at)
     values ($1, $2::jsonb, now(), case when $3::int is null then null else now() + make_interval(secs => $3::int) end)
     on conflict (cache_key) do update set body = excluded.body, fetched_at = now(), expires_at = excluded.expires_at`,
    [key, JSON.stringify(body), ttlSec],
  );
  // 만료된 행은 남겨 두지 않는다(SPEC: Open API 데이터는 30일 안에 갱신).
  await db.query("delete from api_cache where expires_at < now()");
  return body;
}
