-- 13단계 회원·커뮤니티.
-- 앞 네 표는 Auth.js Postgres 어댑터(@auth/pg-adapter)가 쓰는 표다. 이름과 열은 어댑터가 정해 바꿀 수 없다.
-- 개인정보 최소: name·image는 저장하지 않는다(src/auth.ts profile), 구글 토큰도 저장하지 않는다(linkAccount에서 버림).
-- 탈퇴하면 users 한 줄을 지우고 나머지는 on delete cascade로 함께 지운다.
create table users (
  id serial primary key,
  name varchar(255),
  email varchar(255),           -- 로그인 연결에만 쓴다. 화면에 보여 주지 않는다.
  "emailVerified" timestamptz,
  image text,
  nickname varchar(12) unique,  -- 빌드업 표시 이름. 사용자가 정한다.
  created_at timestamptz not null default now()
);

create table accounts (
  id serial primary key,
  "userId" integer not null references users(id) on delete cascade,
  type varchar(255) not null,
  provider varchar(255) not null,
  "providerAccountId" varchar(255) not null,
  refresh_token text,
  access_token text,
  expires_at bigint,
  id_token text,
  scope text,
  session_state text,
  token_type text,
  unique (provider, "providerAccountId")
);

create table sessions (
  id serial primary key,
  "userId" integer not null references users(id) on delete cascade,
  expires timestamptz not null,
  "sessionToken" varchar(255) not null unique
);

create table verification_token (
  identifier text not null,
  expires timestamptz not null,
  token text not null,
  primary key (identifier, token)
);

create table community_post (
  id serial primary key,
  user_id integer not null references users(id) on delete cascade,
  title varchar(60) not null,
  body varchar(2000) not null,
  formation varchar(12),        -- 첨부 스쿼드: "4-2-3-1" 꼴. 없으면 스쿼드 없는 글.
  spids integer[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index community_post_recent on community_post (created_at desc);
create index community_post_user on community_post (user_id, created_at desc);

create table community_comment (
  id serial primary key,
  post_id integer not null references community_post(id) on delete cascade,
  user_id integer not null references users(id) on delete cascade,
  body varchar(500) not null,
  created_at timestamptz not null default now()
);
create index community_comment_post on community_comment (post_id, created_at);
create index community_comment_user on community_comment (user_id, created_at desc);

-- 추천은 글마다 한 사람 한 번.
create table community_like (
  post_id integer not null references community_post(id) on delete cascade,
  user_id integer not null references users(id) on delete cascade,
  primary key (post_id, user_id)
);
