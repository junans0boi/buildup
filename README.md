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
pnpm collect:datacenter:probe              # 1) 해리 케인 원본 응답 2개를 .cache/datacenter-samples/에 저장 (요청 2회)
pnpm db:migrate                            # 2) datacenter_player 테이블
pnpm collect:datacenter                    # 3) ranker_stat 카드의 능력치 저장 (파서를 채운 뒤에만)
pnpm collect:datacenter --max=50 101000001 # 상한 조정, spid 추가
```

규칙(코드가 강제함)
- 요청 간격 3초 이상, 1회 최대 300회(`--max`), 일반 수집은 하루 1회(`collect_log` source `datacenter`, 실패한 날도 1회로 침).
- User-Agent에 사이트 이름만 밝힌다. 리다이렉트를 따라가지 않는다.
- 프록시·IP 변경·쿠키 위조·캡차 처리·재시도를 하지 않는다.

멈췄을 때(403, 429, 리다이렉트, 캡차, 형식이 바뀐 응답)
- 다시 돌리지 않는다. 그날은 끝이다. 출력된 이유와 `.cache/datacenter-samples/`의 응답을 보고 판단한다.
- 차단이면 수집과 해당 화면을 내리고 Open API 기능만 유지한다(SPEC.md 결정 6). 넥슨이 요청하면 `datacenter_player`를 지운다.

probe 다음 할 일(`PlayerAbility-866202126.html`을 보고)
1. `parsePlayerAbility`(`src/lib/datacenter/parse.ts`)의 능력치 읽기가 맞는지 확인한다. 지금은 "능력치 이름 바로 뒤 숫자"로 임시 구현돼 있고, 맞지 않으면 throw한다.
2. 같은 함수의 `shortcut:` 항목(포지션, 급여, 키, 몸무게, 주발, 특성)을 응답 구조에 맞춰 채운다.
3. 샘플에서 잘라낸 조각으로 `parse.test.ts`에 테스트를 넣고, `ovrByPosition` 결과가 공식 페이지의 포지션 OVR과 같은지 대조한다.
4. 응답이 쿠키 없이는 비어 있거나 오류면 일반 수집을 돌리지 말고 방침을 다시 정한다.
