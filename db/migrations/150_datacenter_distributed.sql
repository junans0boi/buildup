-- 데이터센터 분산 수집(docs/distributed-collect.md). 여러 기기가 A의 DB 하나를 큐로 함께 쓴다.

-- 대상 카드 큐. priority 0 랭커 카드, 1 최근 3시즌, 2 나머지. 채우기는 `pnpm collect:dc:seed`.
create table datacenter_queue (
  spid int primary key,
  priority smallint not null,
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'failed')),
  collector text,              -- 가져간(또는 마지막으로 처리한) 기기
  attempted_at timestamptz,
  error text
);
create index datacenter_queue_pick on datacenter_queue (priority, spid) where status = 'pending';

-- 전역 중지 플래그. cleared_at이 비어 있는 줄이 하나라도 있으면 모든 기기가 멈춘다. 끄기는 사람이 `pnpm collect:dc:clear-stop`.
create table datacenter_stop (
  id bigserial primary key,
  collector text not null,
  reason text not null,
  stopped_at timestamptz not null default now(),
  cleared_at timestamptz
);

-- 요청 한 건마다 한 줄. 기기별 하루 상한도 이 표로 센다.
create table datacenter_request_log (
  id bigserial primary key,
  collector text not null,
  at timestamptz not null default now(),
  spid int,
  status int,                  -- HTTP 상태 코드. 요청 자체가 실패하면 null
  bytes int,
  ms int,                      -- 응답 시간
  result text not null check (result in ('ok', 'block', 'format', 'slow', 'error')),
  detail text
);
create index datacenter_request_log_collector_at on datacenter_request_log (collector, at);

alter table collect_log add column collector text;
