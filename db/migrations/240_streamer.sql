-- 스트리머 랭킹(src/lib/streamer). 넥슨은 스트리머 랭킹을 주지 않아, 스트리머 이름과 FC온라인 구단주명을 직접 두고
-- 구단주명마다 지금 공식경기 등급·순위(official_rank, src/lib/rank)를 붙여 줄 세운다.
-- 갱신은 `pnpm collect:streamer`(서버 systemd timer, 하루 1회)가 하고 화면은 official_rank 캐시만 읽는다.
-- 처음 목록: asdfc.kr 첫 화면의 '공식 등급 랭킹'(2026-12-18 사람이 한 번 읽음, robots.txt 없음·이용약관 없음).
--   플랫폼이 안 적힌 4명(배우·야구선수·가수 표시)은 뺐다. 구단주명은 그 사이트가 이름표 없이 보여 준 값이라 틀릴 수 있다:
--   조회에서 '없음'이 나오면 active = false로 끄고 바로잡는다.
create table streamer (
  id serial primary key,
  name text not null,                    -- 방송 이름
  platform text not null check (platform in ('soop', 'chzzk', 'youtube')),
  channel text,                          -- 방송 채널 주소. 모르면 null
  nickname text not null unique,         -- FC온라인 구단주명(넥슨 랭킹 검색에 쓰는 그대로)
  source text not null,                  -- 목록을 가져온 곳
  checked_on date not null,              -- 출처에서 확인한 날
  active boolean not null default true,  -- false면 화면·갱신에서 뺀다
  created_at timestamptz not null default now()
);

insert into streamer (name, platform, channel, nickname, source, checked_on) values
  ('클리드', 'soop', 'https://ch.sooplive.co.kr/xoals137', '태민김', 'asdfc.kr', date '2026-12-18'),
  ('스맵임', 'soop', 'https://ch.sooplive.co.kr/townboy', '바르셀리아', 'asdfc.kr', date '2026-12-18'),
  ('김민교.', 'soop', 'https://ch.sooplive.co.kr/phonics1', '교로텔리', 'asdfc.kr', date '2026-12-18'),
  ('키리콩', 'soop', 'https://ch.sooplive.co.kr/bug204', '키리콩', 'asdfc.kr', date '2026-12-18'),
  ('임유진', 'soop', 'https://ch.sooplive.co.kr/hm05082', '잉유진', 'asdfc.kr', date '2026-12-18'),
  ('봉준', 'soop', 'https://ch.sooplive.co.kr/khm11903', '독일', 'asdfc.kr', date '2026-12-18'),
  ('서도일', 'soop', 'https://ch.sooplive.co.kr/tjaudtn123', '노력천재', 'asdfc.kr', date '2026-12-18'),
  ('문모모', 'soop', 'https://ch.sooplive.co.kr/doormomo', '구끼마눌탈모모', 'asdfc.kr', date '2026-12-18'),
  ('킴성태', 'soop', 'https://ch.sooplive.co.kr/rrvv17', '소희남편', 'asdfc.kr', date '2026-12-18'),
  ('퍼터키컨충', 'soop', 'https://ch.sooplive.co.kr/5015zz', '매너게임한수부탁', 'asdfc.kr', date '2026-12-18'),
  ('써니', 'soop', 'https://ch.sooplive.co.kr/heesunn', '텐포도맛', 'asdfc.kr', date '2026-12-18'),
  ('이상호', 'soop', 'https://ch.sooplive.co.kr/lshooooo', '메시연', 'asdfc.kr', date '2026-12-18'),
  ('꾸티뉴', 'soop', 'https://ch.sooplive.co.kr/aksen7833', '꾸잔사마', 'asdfc.kr', date '2026-12-18'),
  ('뿌꾸', 'soop', 'https://ch.sooplive.co.kr/galsa', '어둠의나나팬', 'asdfc.kr', date '2026-12-18'),
  ('(주)박사장', 'soop', 'https://ch.sooplive.co.kr/wnstn0905', 'BBAALLLL', 'asdfc.kr', date '2026-12-18'),
  ('곽튜브', 'youtube', null, '여행과인생', 'asdfc.kr', date '2026-12-18'),
  ('빅윈', 'soop', 'https://ch.sooplive.co.kr/dstv', '포병부대', 'asdfc.kr', date '2026-12-18'),
  ('쪼이', 'soop', 'https://ch.sooplive.co.kr/joyjo2', '꼼이파파', 'asdfc.kr', date '2026-12-18'),
  ('마빡', 'soop', 'https://ch.sooplive.co.kr/vbvb1230', '데이비드베컴', 'asdfc.kr', date '2026-12-18'),
  ('벨로드', 'soop', 'https://ch.sooplive.co.kr/sskss1606', '벨로드', 'asdfc.kr', date '2026-12-18'),
  ('정준홍', 'soop', 'https://ch.sooplive.co.kr/x2122x', 'LICTFE', 'asdfc.kr', date '2026-12-18'),
  ('스카우터', 'soop', 'https://ch.sooplive.co.kr/dlckdghk1', '크라우터', 'asdfc.kr', date '2026-12-18'),
  ('믹슈', 'soop', 'https://ch.sooplive.co.kr/galsa', '굴리트', 'asdfc.kr', date '2026-12-18'),
  ('금강신', 'soop', 'https://ch.sooplive.co.kr/tlgus9801', '금강신', 'asdfc.kr', date '2026-12-18'),
  ('남현승', 'youtube', null, '천년사이다', 'asdfc.kr', date '2026-12-18'),
  ('싸커러리', 'soop', 'https://ch.sooplive.co.kr/billowman', '싸커러리', 'asdfc.kr', date '2026-12-18'),
  ('걍하리', 'soop', 'https://ch.sooplive.co.kr/bxw0pal0', '걍하리', 'asdfc.kr', date '2026-12-18'),
  ('오아', 'soop', 'https://ch.sooplive.co.kr/legendhyuk', '바이에른오아', 'asdfc.kr', date '2026-12-18'),
  ('장츄르', 'soop', 'https://ch.sooplive.co.kr/jang2193', 'SOOP장츄르', 'asdfc.kr', date '2026-12-18'),
  ('으-네', 'soop', 'https://ch.sooplive.co.kr/seh0305', '서으네', 'asdfc.kr', date '2026-12-18'),
  ('카민.', 'soop', 'https://ch.sooplive.co.kr/hjk2898', 'SOOP카민', 'asdfc.kr', date '2026-12-18'),
  ('오메킴', 'soop', 'https://ch.sooplive.co.kr/rlatldgus', '학동역골잡이', 'asdfc.kr', date '2026-12-18'),
  ('미남재형', 'youtube', null, '토트넘족구단', 'asdfc.kr', date '2026-12-18'),
  ('나선욱', 'youtube', null, '데이비드욱', 'asdfc.kr', date '2026-12-18'),
  ('꿀탱탱', 'soop', 'https://ch.sooplive.co.kr/zkwks4413', '탱글랜드', 'asdfc.kr', date '2026-12-18'),
  ('황원태', 'soop', 'https://ch.sooplive.co.kr/hwt1014', '씬원따잇', 'asdfc.kr', date '2026-12-18'),
  ('저라뎃', 'soop', 'https://ch.sooplive.co.kr/joey1114', '저창FC', 'asdfc.kr', date '2026-12-18'),
  ('깨박이', 'soop', 'https://ch.sooplive.co.kr/dlghfjs', 'FC깨박', 'asdfc.kr', date '2026-12-18'),
  ('나는상윤', 'soop', 'https://ch.sooplive.co.kr/sky2713', '슛해슛', 'asdfc.kr', date '2026-12-18'),
  ('라거머핀', 'soop', 'https://ch.sooplive.co.kr/lalapin', '찐순덕여왕', 'asdfc.kr', date '2026-12-18'),
  ('감스트', 'soop', 'https://ch.sooplive.co.kr/devil0108', '감스트', 'asdfc.kr', date '2026-12-18'),
  ('차쯔키', 'soop', 'https://ch.sooplive.co.kr/chachki', '감차쯔키', 'asdfc.kr', date '2026-12-18'),
  ('무해', 'soop', 'https://ch.sooplive.co.kr/nmoohae1205', '무무해', 'asdfc.kr', date '2026-12-18'),
  ('표밤', 'soop', 'https://ch.sooplive.co.kr/kdsr6017', '표밤', 'asdfc.kr', date '2026-12-18'),
  ('아뚱', 'soop', 'https://ch.sooplive.co.kr/gjstn7637', 'A뚱마드리드', 'asdfc.kr', date '2026-12-18'),
  ('준밧드', 'soop', 'https://ch.sooplive.co.kr/gksdidqksxn', '골넣으면나이쨔', 'asdfc.kr', date '2026-12-18'),
  ('태영', 'soop', 'https://ch.sooplive.co.kr/xodud1898', '발명보', 'asdfc.kr', date '2026-12-18'),
  ('박퍼니', 'soop', 'https://ch.sooplive.co.kr/roket0829', '37살박퍼니', 'asdfc.kr', date '2026-12-18');
