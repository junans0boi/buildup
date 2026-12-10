-- 커뮤니티 신고와 운영자 숨김.
-- 신고 대상: comment_id가 없으면 글(post_id) 신고, 있으면 그 글에 달린 댓글 신고.
-- 대상이 지워지면 신고도 cascade로 지운다. 신고한 회원이 탈퇴해도 지운다.
create table community_report (
  id serial primary key,
  post_id integer not null references community_post(id) on delete cascade,
  comment_id integer references community_comment(id) on delete cascade,
  user_id integer not null references users(id) on delete cascade,
  reason varchar(10) not null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,      -- 운영자가 숨김 확정·기각하면 채운다. 채워진 신고는 자동 숨김 수에 넣지 않는다.
  unique nulls not distinct (user_id, post_id, comment_id)  -- 같은 사람은 같은 대상을 한 번만
);
create index community_report_open on community_report (post_id, comment_id) where resolved_at is null;
create index community_report_user on community_report (user_id, created_at desc);

-- 숨긴 글·댓글. null이면 보인다.
alter table community_post add column hidden_at timestamptz;
alter table community_comment add column hidden_at timestamptz;
