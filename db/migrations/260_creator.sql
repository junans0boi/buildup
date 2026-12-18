-- 홈 스트리머 탭(src/lib/streamer/nexon.ts): 넥슨 메인 '인플루언서 랭킹'(크리에이터·프로게이머 각 30명)을 그대로 보여 주고,
-- 넥슨이 주지 않는 게임 닉네임·방송국 주소를 사람별로 여기 둔다. 키는 넥슨 사진 주소의 파일 이름(…/profile/C005.png → C005).
-- 랭킹을 받을 때마다 새로 보인 사람을 넣는다. 이름이 streamer 표(240, asdfc.kr 명단)와 맞으면 그 닉네임·방송국으로 채운다.
-- 방송 중 주소(liveUrl)가 보이면 방송국 주소를 고친다. 닉네임이 없으면 공식 1vs1 랭킹에서 같은 점수(elo ±0.02)를
-- 쪽 이분 탐색으로 찾는다(요청 한 번에 한 걸음, search_lo~hi가 남은 범위). 못 찾으면 missed_at, 하루 뒤 다시.
-- streamer 표는 이름 맞추기에만 쓴다. 등급을 사람마다 묻던 collect:streamer는 없앴다(250 권한은 쓰는 곳 없음).
create table creator (
  ckey text primary key,                 -- 사진 파일 이름(C005)
  name text not null,                    -- 넥슨이 보여 주는 방송인 이름
  platform text check (platform in ('soop', 'chzzk')),
  channel text,                          -- 방송국 주소. 모르면 null
  nickname text,                         -- FC온라인 구단주명. 모르면 null
  search_lo int,                         -- 닉네임 찾는 중인 공식 랭킹 쪽 범위(1~500)
  search_hi int,
  missed_at timestamptz,                 -- 마지막으로 못 찾은 때(1만 위 밖 등)
  updated_at timestamptz not null default now()
);
