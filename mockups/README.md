# 목업 규칙 (v2: FC온라인 시각 언어 + 빌드업 친절함)

## 정체성
- 게임과 같은 세계: 남색 띠(`.band`, 삼각 패턴), 비스듬한 평행사변형 버튼(`.btn-go`, `.skew`), 네온 그린 주 행동, 게임 카드(`.pcard`), 포지션 색 칩(`.pos fw|mf|df|gk`), 강화 등급 배지(`.grade bronze|silver|gold|plat`), 클래스 배지(`.cls`).
- 빌드업만의 친절함: 화면 맨 위 "지금 할 일" 단계(`.steps`, 현재 `aria-current="step"`, 끝난 단계 `.done`), 닫을 수 있는 첫 방문 팁(`.tipbox`), 게임 용어는 처음 나올 때 `.term` 툴팁, 숫자 옆에 한 줄 풀이 문장, 결론을 먼저 한 줄로.
- 넥슨·EA 로고, 공식 배너 이미지, 공식 사이트 레이아웃 복제 금지. 경쟁사(FCGG·FC INFO·토마스 스튜디오) 디자인도 따라 하지 않는다(기능 참고만: docs/competitors/).

## 기술
- 정적 HTML + Tailwind CDN. `<head>`는 index.html과 같게: tailwindcss CDN → `assets/tailwind-config.js` → `assets/style.css`.
- 헤더·푸터·목업 배너는 squad.html에서 그대로 복사(헤더 메뉴는 이미 전 화면 링크 포함). 현재 페이지 링크의 `aria-current="page"`와 강조 클래스만 바꾼다. 새 페이지는 메뉴 항목 순서를 건드리지 않는다.
- 가독성: 본문 글자는 15px 이상(`text-[15px]` 미만 금지), 연한 글자색은 `text-muted`까지만, 콘텐츠는 흰 `.panel` 위에 올린다. 바탕(`bg`)과 같은 색 위에 글자를 직접 올리지 않는다.
- 색: navy, navy-2, bg, ink, muted, line, lime(버튼, 글자색은 navy), lime-ink(흰 바탕의 초록 글자), sky(정보·근거 막대), warn(약점·주의만). 새 색 금지.
- 글꼴: 한글 Pretendard, 숫자·OVR·영문 약어는 `.num`/`.font-num`(Chakra Petch).
- 패널: `.panel` + 제목 `.panel-head`(왼쪽 라임 막대). 페이지 제목 영역은 `.band`(필요하면 `.band-cut`).
- 선수 이미지: `https://fco.dn.nexoncdn.co.kr/live/externalAssets/common/players/p{pid}.png` (케인 202126, 손흥민 200104, 음바페 231747). `onerror`로 숨김.
- 피하기: 대문자 라벨, 가운데 점으로 이은 메타 문자열, 이모지 아이콘, 장식용 그라데이션, 링크 끝 →.
- 숫자는 예시. 동작은 최소한의 인라인 JS만. 클릭 대상 최소 44px, 포커스 보이게, 375px에서 가로 스크롤 없게.

## 화면 목록
index 홈, player 선수 찾기·상세, squad 스쿼드 짜기, record 전적 보기, teamcolor 팀컬러, manager 감독모드, enhance 육성 계산기, market 시세, tier 랭커 선수 티어, analysis 플레이 분석, shop 현질 효율, terms 용어 사전, policy 데이터 이용 정책, community 커뮤니티, fun 재미.
