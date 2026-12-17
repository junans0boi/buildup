-- 선수 찾기 상세 필터(리그·클럽·대륙·국적·출생년도·체격·개인기·명성). 수집기가 이미 받는 PlayerAbility 응답의 카드 정보 줄에서 읽는다
-- (src/lib/datacenter/parse.ts parseCardDetails). 이 칼럼이 생기기 전에 받은 카드는 null이고, `pnpm collect:dc:seed`가 낮은 우선순위(4)로 다시 큐에 넣는다.
alter table datacenter_player
  add column birth date,
  add column physique text,      -- 넥슨 표기 그대로, 예: '보통(고유)'. 공식 필터 값은 괄호 앞(마름·보통·건장)
  add column skill_move smallint, -- 개인기 별 수
  add column reputation text,    -- 명성, 예: '레전더리'
  add column league_id int,
  add column club_id int,
  add column nation_id int;

-- 응답에 리그는 엠블럼 번호만 있어 name은 비어 있다(사람이 채운다). 클럽·국적은 번호와 이름이 함께 온다.
create table datacenter_league (id int primary key, name text);
create table datacenter_club (id int primary key, name text not null);
-- continent: 공식 대륙 필터 값(2 유럽, 3 아프리카, 4 남미, 5 아시아, 6 오세아니아, 7 북중미). 국적 이름으로 정한다(src/lib/player/continent.ts). 모르면 null
create table datacenter_nation (id int primary key, name text not null, continent smallint);

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'collector') then
    grant select, insert, update on datacenter_league, datacenter_club, datacenter_nation to collector;
  end if;
end $$;
