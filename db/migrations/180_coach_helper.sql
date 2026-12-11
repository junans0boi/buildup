-- 넥슨 데이터센터 코치헬퍼 캐시(src/lib/coachhelper). 전체를 미리 모으지 않고, 방문자가 스쿼드메이커에서 고른 선수·자리만
-- 그때 받아 둔다(POST /datacenter/CoachHelperRecommendCoachList, CoachHelperRecommendCoachListForPlayer).
-- 코치헬퍼는 매일 10:00(한국 시각) 기준이라 그 시각 뒤에 받은 것만 쓴다.
-- 요청 순번·하루 상한은 시세와 같은 price_fetch_slot, 요청 기록은 datacenter_request_log(collector = 'site-coachhelper'),
-- 차단 시 중지는 datacenter_stop을 수집기와 함께 쓴다.
create table coach_helper (
  spid int not null default 0,          -- 0이면 포지션 결과, 아니면 그 선수 결과
  position smallint not null,           -- 넥슨 spposition(n4PositionNo)
  data jsonb not null,                  -- parseCoachHelper 결과
  fetched_at timestamptz not null default now(),
  primary key (spid, position)
);
