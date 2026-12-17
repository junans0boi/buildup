-- 지금 공식경기 등급 캐시(src/lib/rank). Open API는 역대 최고 등급만 주어, 누가 전적을 열면 그 구단주명 하나만
-- 넥슨 공식 랭킹 검색(GET /datacenter/rank_inner?rt=1vs1&strCharacterName=…)에서 받아 1시간 둔다(랭킹이 1시간마다 갱신).
-- 랭커 목록은 훑지 않는다. 랭킹은 1~10,000위까지라 그 밖이면 rank·division이 null인 줄로 "순위 밖"을 둔다.
-- 요청 순번·하루 상한은 시세와 같은 price_fetch_slot, 요청 기록은 datacenter_request_log(collector = 'site-rank'),
-- 차단 시 중지는 datacenter_stop을 수집기와 함께 쓴다.
create table official_rank (
  nickname text primary key,            -- 소문자로 맞춘 구단주명
  division int,                          -- 지금 등급(division.json id). 순위 밖이거나 엠블럼이 없으면 null
  rank int,                              -- 공식경기 순위. null이면 1만 위 밖
  points numeric(8, 2),                  -- 랭킹점수(ELO)
  fetched_at timestamptz not null default now()
);
