-- 랭킹(1만 위) 밖 구단주의 지금 등급(src/lib/rank). 순위 밖이면 프로필 팝업(/profile/squad/popup/{번호})의 등급 엠블럼을
-- division에 두고(rank·points는 null), 그 엠블럼이 감독모드(ico_rank{n}_m)면 manager = true. 랭커 줄은 항상 false.
alter table official_rank add column manager boolean not null default false;
