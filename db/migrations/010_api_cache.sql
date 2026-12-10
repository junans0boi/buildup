-- Open API 응답 캐시. 개발 키 일일 1,000건 한도를 지키기 위해 전적 검색이 쓴다.
-- expires_at이 null이면 영구(경기 상세처럼 바뀌지 않는 값). body에는 파싱한 요약 형태만 넣고 원본 응답은 넣지 않는다.
create table api_cache (
  cache_key text primary key,
  body jsonb not null,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz
);
create index api_cache_expires on api_cache (expires_at) where expires_at is not null;
