-- 넥슨 FC온라인 데이터센터 선수 상세(POST /datacenter/PlayerAbility) 수집 결과. 1강·팀컬러 없음 기준, 카드마다 최신 한 줄.
-- 수집 기록은 collect_log(source = 'datacenter')에 남는다. 넥슨이 요청하면 이 테이블과 해당 화면을 내린다(SPEC.md).
create table datacenter_player (
  spid int primary key,
  stats jsonb not null,        -- 세부 능력치 34종 {"속력": 90, ...}, 키는 src/lib/ovr STAT_NAMES
  positions text[],            -- 아래 항목은 응답에 있는 것만 채운다. 없으면 null
  pay int,
  height int,                  -- cm
  weight int,                  -- kg
  foot text,
  traits text[],
  collected_at timestamptz not null default now()
);
create index datacenter_player_collected on datacenter_player (collected_at);
