-- 메타 데이터 (Open API 정적 JSON). 30일 안에 갱신한다.
create table meta_class (id int primary key, name text not null, img text, updated_at timestamptz not null default now());
create table meta_position (id int primary key, name text not null, updated_at timestamptz not null default now());
create table meta_division (id int primary key, name text not null, updated_at timestamptz not null default now());
create table meta_matchtype (id int primary key, name text not null, updated_at timestamptz not null default now());
create table meta_player (
  spid int primary key,
  name text not null,
  class_id int not null,   -- spid 앞 3자리
  pid int not null,        -- spid 뒤 6자리, 이미지 p{pid}.png
  updated_at timestamptz not null default now()
);
create index meta_player_pid on meta_player (pid);
create index meta_player_name on meta_player (name);

-- 수집 기록. 원본 경기 기록은 저장하지 않고 집계 결과만 둔다는 SPEC 제약을 지키기 위해 이 테이블에는 건수와 상태만 둔다.
create table collect_log (
  id bigserial primary key,
  source text not null,
  fetched_at timestamptz not null default now(),
  row_count int not null default 0,
  status text not null check (status in ('ok', 'error')),
  error text
);
