-- 스트리머 등급 갱신(`pnpm collect:streamer`)을 수집기 계정으로 돌리기 위한 최소 권한.
-- 목록 읽기, 지금 등급 캐시 쓰기, 시세와 함께 쓰는 데이터센터 요청 순번(하루 500회) 갱신만 준다.
grant select on streamer to collector;
grant select, insert, update on official_rank to collector;
grant select, update on price_fetch_slot to collector;
