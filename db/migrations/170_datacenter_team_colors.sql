-- 카드가 속한 팀컬러. PlayerAbility 응답의 teamcolor_selector_wrap(src/lib/datacenter/parse.ts parseTeamColors).
-- [{"id":2006,"name":"잉글랜드","kind":"belong"}, {"id":40261,"name":"2021 잉글랜드","kind":"relation"}, ...]
-- 이 칼럼이 생기기 전에 받은 카드는 null이다(응답 원본을 남기지 않아 다시 받아야 채워진다). 옛 수집기 코드는 이 칼럼을 건드리지 않는다.
-- collector 계정은 datacenter_player 표 단위 insert·update 권한이 있어 grant를 더 할 필요가 없다.
alter table datacenter_player add column team_colors jsonb;
create index datacenter_player_team_colors on datacenter_player using gin (team_colors jsonb_path_ops);
