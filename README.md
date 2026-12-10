# BuildUp(빌드업)

FC온라인 초보자용 선수 키우기 도우미. 기획은 SPEC.md, 계획은 PLAN.md.

## 개발 시작
```bash
pnpm install
cp .env.example .env.local   # NEXON_API_KEY, DATABASE_URL 채우기 (저장소에 올리지 않음)
createdb buildup             # 로컬 PostgreSQL 16
pnpm db:migrate              # 스키마 적용
pnpm collect:meta            # Open API 메타 수집 (하루 1회면 충분)
pnpm collect:ranker           # 랭커 통계 수집 (전적 검색 캐시에 나온 선수만, 약 8회 호출)
pnpm dev
```
- 검증: `pnpm test`, `pnpm typecheck`, `pnpm lint`
- 화면 목업: `mockups/` (정적 HTML)

## 데이터센터 선수 수집 (사람이 직접 실행)
넥슨 FC온라인 홈페이지 데이터센터에서 선수 능력치를 받는다. Claude 세션은 넥슨에 요청하지 않는다. 수집 코드는 `src/lib/datacenter/`에 있다.

```bash
pnpm collect:datacenter:probe              # 1) 해리 케인 원본 응답 2개를 .cache/datacenter-samples/에 저장 (요청 2회, DB 안 씀)
pnpm db:migrate                            # 2) datacenter_player, 분산 수집 큐·중지 플래그·요청 로그 테이블
pnpm collect:dc:seed                       # 3) 큐 채우기 (넥슨 요청 없음)
pnpm collect:dc:worker                     # 4) 기기마다 실행. .env에 COLLECTOR_NAME 필요. --max=2000(기기별 하루 상한)
pnpm collect:dc:status                     # 기기별 오늘 처리 수, 큐, 중지 플래그, 최근 오류 (넥슨 요청 없음)
pnpm collect:dc:clear-stop                 # 전역 중지 플래그 끄기 (원인을 확인한 사람만)
```

여러 기기로 나눠 받는 방법은 [docs/distributed-collect.md](docs/distributed-collect.md)에 있다.

규칙(코드가 강제함)
- 기기마다 요청 간격 3초 이상, 하루 상한 기본 2,000회(`--max`, 한국 시간 기준, `datacenter_request_log`로 셈).
- 한 기기라도 막히면(차단·형식 변경·크게 느려짐) 전역 중지 플래그를 켜고 모든 기기가 멈춘다. 자동 재시도 없음.
- User-Agent에 사이트 이름만 밝힌다. 리다이렉트를 따라가지 않는다.
- 프록시·IP 변경·쿠키 위조·캡차 처리·재시도를 하지 않는다.

멈췄을 때(403, 429, 리다이렉트, 캡차, 형식이 바뀐 응답)
- 다시 돌리지 않는다. 그날은 끝이다. `pnpm collect:dc:status`와 `.cache/logs/`의 기기별 로그를 보고 판단한다. 플래그는 사람이 끈다.
- 차단이면 수집과 해당 화면을 내리고 Open API 기능만 유지한다(SPEC.md 결정 6). 넥슨이 요청하면 `datacenter_player`를 지운다.

probe 결과(2026-12-10, 해리 케인)
- 파서를 실제 응답 구조에 맞췄다(`src/lib/datacenter/parse.ts`). 능력치 34종, 넥슨 포지션별 OVR, 대표 포지션, 급여, 키·몸무게, 양발, 특성을 읽는다.
- 우리 OVR 공식(`src/lib/ovr/`)이 넥슨 포지션별 OVR과 SW를 빼고 모두 같다. SW는 넥슨 값을 그대로 저장한다.
- 형식이 바뀌면 파서가 throw하고 수집기는 멈춘다. 그때는 다시 `probe`로 샘플을 받아 고친다.
