-- 현질 계산(/shop). 매일 00:10 KST 수집기(scripts/collect-shop.mts, src/lib/shop/collect.ts)가 채우고 화면은 읽기만 한다.
-- 근거: docs/shop-audit.md 7-2. 넥슨 팩 순위는 "개봉일 0~1시 기준가"라 자정 직후에 받는다.

-- 웹샵 '일반 상품' 목록(로그인 없이 GET /Shop/List). 매일 통째로 다시 받아 목록에 없으면 on_sale = false.
create table shop_product (
  pid int primary key,                    -- 웹샵 strPid
  name text not null,                     -- 웹샵 이름 그대로
  fc int not null,
  lim smallint,                           -- 구매 제한 횟수(웹 기준). null = 제한 없음
  per text check (per in ('계정', '월')),
  starts_at timestamptz,
  until timestamptz,                      -- 판매 끝. null = 끝 없음
  img text,                               -- 넥슨 CDN 이미지
  parts jsonb not null,                   -- 구성품 [{name, qty}] (웹샵 표기 그대로)
  on_sale boolean not null default true,
  seen_at timestamptz not null default now()
);

-- 넥슨 확률표(iteminfo.nexon.com/probability/fco?sn=). 구성품 이름 → sn은 title로 맞춘다.
-- iteminfo가 서버 요청을 막으면(Cloudflare) 브라우저에서 내보낸 표를 --import로 넣는다.
create table shop_part (
  sn int primary key,
  title text not null,
  rows jsonb not null,                    -- [{grade, item, count, pct}]
  fetched_at timestamptz not null default now()
);

-- 구성품 1개 가치(BP). 상품 가치 = 구성품 × 개수의 합(묶음 구성품은 pool로 함께 센다).
-- 받지 못한 날은 줄을 고치지 않는다(at이 오래되면 화면이 그 상품을 추천에서 뺀다).
create table pack_value (
  sn int primary key,
  at timestamptz not null,                -- 선수 가치를 받은 시각
  mean double precision not null,
  q double precision[],                   -- 20등분 값(5%, 15%, … 95% 지점). 묶음 구성품은 null
  pool jsonb,                             -- 흥부 하우스·설탕 단지처럼 모아야 값이 나는 구성품의 계산 재료
  est boolean not null default false,     -- 넥슨 미공개 확률을 가정함(판 14칸 균등, 26KB ALL 균등)
  low boolean not null default false      -- 목록을 끝까지 못 받아 모자란 순위를 마지막 값으로 채움(하한)
);

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'collector') then
    grant select, insert, update on shop_product, shop_part, pack_value to collector;
  end if;
end $$;
