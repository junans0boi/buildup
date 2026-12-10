-- 선수 이름 부분일치 검색용 (ILIKE '%케인%'). pg_trgm이 없으면 이 마이그레이션은 실패한다.
create extension if not exists pg_trgm;
create index meta_player_name_trgm on meta_player using gin (name gin_trgm_ops);
create index meta_player_class on meta_player (class_id);
