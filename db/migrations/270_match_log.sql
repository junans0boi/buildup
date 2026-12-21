-- 전적·분석 '날짜·시간대' 탭(src/lib/record/daily.ts). 전적을 볼 때 이미 받은 경기 상세로 검색된 사람 쪽만 한 판에 한 줄 쌓는다.
-- 넥슨에 더 묻지 않는다. 같은 판은 on conflict do nothing으로 한 줄. 상대 쪽은 쌓지 않는다.
-- played_at은 넥슨 matchDate(시간대 없는 UTC)를 UTC로 넣고, 화면에서 한국 시각으로 날짜·요일·시간을 나눈다(toKst와 같은 규칙).
-- 31일이 지난 줄은 쌓는 함수(saveMatchLog)가 지운다. 화면은 30일만(한국 날짜 경계 여유 1일). SPEC 보관 규칙(30일 안 갱신)에 맞춤.
create table match_log (
  ouid varchar(64) not null,               -- 검색된 구단주
  match_type smallint not null,            -- 50 공식경기, 52 감독모드 …
  played_at timestamptz not null,          -- matchDate(UTC)
  match_id varchar(64) not null,
  result char(1) not null check (result in ('승', '무', '패')),
  goals_for smallint,                      -- 몰수 경기는 null(골 평균에서 빼는 전적 규칙과 같게)
  goals_against smallint,
  primary key (ouid, match_type, played_at, match_id)  -- 화면 조회(사람·종류·기간)를 이 인덱스 하나로 읽는다
);
create index match_log_played on match_log (played_at); -- 31일 정리용
