-- 팀컬러 효과 표(src/lib/datacenter/team-color.ts). 데이터센터 팀컬러 목록 + TeamColorDetail에서 받는다(`pnpm collect:teamcolor`).
-- category: affiliation(소속)·feature(특성)·enhance(강화), type: club·nation·grade(강화)·relation(관계)·special(스페셜). 데이터센터 목록 필터 값 그대로.
-- levels: 단계 순 [{"need":3,"ovr":1,"stats":{}}, ..., {"need":11,"ovr":4,"stats":{"골 결정력":3,"중거리 슛":3}}]. 능력치 이름은 src/lib/ovr STAT_NAMES.
-- 단일팀(90000000)·단일국가(91000000)는 데이터센터 목록에 없어 이 표에도 없다.
-- 요청 기록은 datacenter_request_log(collector = 'team-color'). 분산 수집 큐·중지 플래그는 쓰지 않는다.
create table team_color (
  id int primary key,
  name text not null,
  category text check (category in ('affiliation', 'feature', 'enhance')),
  type text check (type in ('club', 'nation', 'grade', 'relation', 'special')),
  description text not null,
  min_grade smallint,            -- 강화 팀컬러 조건 강화 단계(금빛 물결 = 8강 이상). 나머지는 null
  levels jsonb not null,
  fetched_at timestamptz not null default now()
);

-- 분산 수집기 계정(collector)이 있는 운영 DB에서만 이 표 쓰기 권한을 준다(로컬 개발 DB에는 계정이 없다).
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'collector') then
    grant select, insert, update on team_color to collector;
  end if;
end $$;
