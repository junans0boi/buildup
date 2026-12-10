-- Open API /fconline/v1/ranker-stats 수집 결과. 선수·포지션마다 최신 값 한 줄만 둔다.
-- stats에는 응답의 status(경기당 평균 슛·패스 등)를 파싱한 형태로 넣는다.
create table ranker_stat (
  match_type int not null,
  spid int not null,
  position int not null,
  match_count int not null,
  stats jsonb not null,
  create_date text not null,   -- 넥슨이 이 통계를 만든 시각(응답의 createDate 그대로)
  collected_at timestamptz not null default now(),
  primary key (match_type, spid, position)
);
create index ranker_stat_rank on ranker_stat (match_type, position, match_count desc);
