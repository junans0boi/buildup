-- 홈 '내 구단': 로그인한 사람이 등록한 FC온라인 계정(한 사람당 최대 3개). 본인 인증은 하지 않는다.
-- summary는 홈 카드에 쓰는 요약(지금 등급·최근 20경기·지금 스쿼드·약점 한 줄, src/lib/home/club.ts).
-- 등록할 때와 '새로 받기'를 눌렀을 때만 만들고, 홈은 저장된 값을 그대로 보여 준다(넥슨에 다시 묻지 않음).
-- 탈퇴하면 users 줄과 함께 지운다.
create table user_fc_account (
  id serial primary key,
  user_id integer not null references users(id) on delete cascade,
  nickname varchar(30) not null,          -- 등록할 때 넣은 구단주명
  ouid varchar(64) not null,              -- Open API 계정 식별자
  sort smallint not null check (sort between 0 and 2),  -- 탭 순서. 0~2라 한 사람당 3개까지
  summary jsonb,
  summary_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, sort),
  unique (user_id, ouid)
);
