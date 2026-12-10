-- 선수 시세 캐시(src/lib/price). 전체를 미리 모으지 않고, 방문자가 화면에서 고른 카드·강화만 그때 넥슨 데이터센터
-- (POST /datacenter/PlayerPriceGraph)에서 받아 현재가만 둔다. 데이터센터 시세는 하루 단위라 같은 날(한국 날짜)에는 다시 묻지 않는다.
-- 일별 시세(365일)는 화면에서 쓰지 않아 저장하지 않는다(11단계 시세 추이에서 다시 정한다).
-- 요청 기록은 datacenter_request_log(collector = 'site-price'), 차단 시 중지는 datacenter_stop을 수집기와 함께 쓴다.
create table player_price (
  spid int not null,
  grade smallint not null check (grade between 1 and 13),   -- 강화 단계
  price bigint not null,                                     -- 현재가(BP)
  fetched_at timestamptz not null default now(),
  primary key (spid, grade)
);

-- 사이트 서버 전체가 함께 쓰는 요청 순번 한 줄. 다음 요청을 보낼 수 있는 때(next_at)와 오늘(한국 날짜) 보낸 수.
-- ver로 낙관적 잠금을 한다: 읽은 ver가 그대로일 때만 고친다.
create table price_fetch_slot (
  id smallint primary key default 1 check (id = 1),
  next_at timestamptz not null default now(),
  day text not null default '',
  n int not null default 0,
  ver int not null default 0
);
insert into price_fetch_slot default values;
