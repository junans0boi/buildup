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
