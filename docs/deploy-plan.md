# 배포 계획 (준비만, 아직 배포 안 함)

2026-12-10 작성. 실제 배포는 PLAN "공개 전 점검"(넥슨 고객센터 문의 발송, 약관 표기 확인) 뒤에 한다.

## 정해진 것
- 서버: OCI Ubuntu(분산 수집기 E-oci와 같은 서버). 접속은 사용자의 로컬 SSH 스크립트로 한다(경로·키는 저장소에 넣지 않는다).
- 도메인: `fc-buildup.kro.kr` → A 레코드 `150.230.2.78` (2026-12-10 `dig`로 확인. AAAA 없음).
- 앞단: Caddy. Let's Encrypt 인증서를 자동으로 받고 갱신한다.
- 배포: GitHub Actions. GitHub Release를 발행하면 배포한다.

## 구성
```
인터넷 ─443/80→ Caddy ─127.0.0.1:3000→ next start (systemd)
                               └─ PostgreSQL 16 (서버 로컬, 외부 비공개)
수집기(meta·ranker·datacenter worker) ─ systemd timer → 같은 DB
B·C·D 분산 수집기 ─ Tailscale → 서버 DB (A 대신 서버가 DB를 맡는다)
```
- `next start` 단일 인스턴스, 로컬 디스크 캐시. Next 문서(self-hosting)상 단일 인스턴스면 cacheHandler·암호화 키·deploymentId 설정이 필요 없다.
- 이미지 최적화(`next/image`)는 쓰지 않으므로 sharp 문제 없음.

## 배포 방식: 서버에서 빌드, 릴리스 폴더 교체
Actions는 SSH로 서버에 들어가 스크립트 하나(`scripts/deploy.sh`, 서버에서 실행)만 부른다.
1. `/srv/buildup/releases/<태그>`에 해당 태그를 clone.
2. `/srv/buildup/shared/.env`를 링크, `pnpm install --frozen-lockfile`, `pnpm build`.
3. `pnpm db:migrate` (마이그레이션은 추가만 하므로 이전 버전과 같이 돌아도 안전해야 한다 — 열 삭제·이름 변경 금지 규칙 유지).
4. `/srv/buildup/current` 심볼릭 링크를 새 릴리스로 바꾸고 `systemctl restart buildup`.
5. `curl -fsS https://fc-buildup.kro.kr/` 확인. 실패하면 링크를 이전 릴리스로 되돌리고 재시작, Actions 실패 처리.
6. 릴리스 폴더는 최근 3개만 남긴다.

서버에서 빌드하는 이유: Actions(x64)와 서버(ARM일 수 있음) 아키텍처가 달라도 문제없고, 산출물 업로드가 필요 없다. 빌드 중에도 기존 `current`가 계속 서비스한다(재시작 몇 초만 끊김).
- shortcut 후보: 서버 메모리가 1GB급이면 빌드가 죽을 수 있다 → 그때 Actions에서 `output: "standalone"`으로 빌드해 올리는 방식으로 바꾼다.

### GitHub Actions (`.github/workflows/deploy.yml`, 배포 때 만든다)
- 트리거: `release: published`
- Secrets: `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`(배포 전용 새 키, 서버 `authorized_keys`에 `command=`로 deploy.sh만 허용), `DEPLOY_KNOWN_HOSTS`
- 앱 비밀값(.env)은 Actions에 넣지 않는다. 서버 `/srv/buildup/shared/.env`(권한 600)에만 둔다.
- 배포 전 단계로 같은 워크플로에서 `pnpm test`·`typecheck`·`lint`를 돌리고 통과해야 SSH 단계로 간다.

## Caddy
```
fc-buildup.kro.kr {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000 {
        flush_interval -1   # Suspense 스트리밍 응답을 바로 흘려보낸다
    }
}
```
- 인증서는 HTTP-01로 받으므로 80·443이 바깥에서 열려 있어야 한다.

## 서버 준비 체크리스트 (배포 당일, 순서대로)
1. 리전 확인(OCI 콘솔). 한국 리전이 아니면 SPEC 결정 1(공개 전 한국 리전 이전)과 어긋나므로 사용자와 다시 정한다. E-oci probe가 통과했으니 데이터센터 차단은 없음.
2. 서버 사양 확인: `nproc`, `free -h`, `uname -m`, 디스크. Swap 2GB 추가(빌드용).
3. (2026-12-10 사용자 확인: 열려 있음. 당일 `curl -I http://fc-buildup.kro.kr`로만 재확인) OCI 방화벽 두 군데 열기: VCN Security List(또는 NSG) ingress 80·443, 그리고 **Ubuntu 이미지 기본 iptables**(OCI 우분투는 22만 열린 REJECT 규칙이 있다 → 80·443 ACCEPT를 REJECT 위에 넣고 `netfilter-persistent save`).
4. Node(현재 개발 v26 계열과 같은 메이저), `corepack`으로 pnpm 12.15.0, PostgreSQL 16, Caddy(공식 apt 저장소) 설치.
5. `buildup` 전용 리눅스 사용자, `/srv/buildup/{releases,shared}`.
6. systemd 유닛 `buildup.service`(`next start -p 3000 -H 127.0.0.1`, `Restart=always`, `EnvironmentFile=/srv/buildup/shared/.env`).
7. DB 이전: A에서 `pg_dump -Fc buildup` → 서버 `pg_restore`. 그 순간 분산 수집기를 모두 멈추고(`collect:dc:clear-stop` 전에 중지 플래그를 켜 두는 식), 이전 뒤 B·C·D·E의 `DATABASE_URL`을 서버 Tailscale 주소로 바꾼다. `docs/distributed-collect.md`의 pg_hba 설정을 서버에 그대로 적용.
8. 수집 타이머(systemd timer): `collect:meta`(하루 1회), `collect:ranker`(SPEC 주기), 서버 몫 datacenter worker(하루 1회). 결과는 `collect_log`로 확인.
9. 운영 `.env`: `NEXON_API_KEY`, `DATABASE_URL`, `AUTH_SECRET`(새로 생성), `AUTH_GOOGLE_ID/SECRET`, `AUTH_URL=https://fc-buildup.kro.kr`, `ADMIN_EMAILS`. 사용자가 직접 서버에 넣는다.
10. (2026-12-10 사용자 등록 완료) Google Cloud 콘솔 OAuth 클라이언트에 승인된 리디렉션 URI `https://fc-buildup.kro.kr/api/auth/callback/google` 추가(사용자).
11. 백업: `pg_dump` 매일 → 서버 로컬 7일 보관 + 주 1회 A로 복사(Tailscale).

## 코드에서 배포 전에 할 일
- `src/auth.ts`의 `trustHost: true` shortcut: `AUTH_URL`을 고정하면 그대로 둬도 되지만, Caddy가 Host를 넘기므로 유지해도 안전. 확인만.
- 넥슨 Open API 일일 한도·캐시(`api_cache`)가 실제 트래픽에서 버티는지: 운영 첫 주 `collect_log`·API 오류 로그로 본다.
- 시세 모듈(사이트 서버가 방문자 요청 때 넥슨에 요청)이 생기면 서버 IP 하나에 요청이 몰린다 → 캐시·간격·하루 상한·전역 중지를 수집기와 같은 규칙으로.
- `/robots.txt`, `sitemap`, 하단 표기(SPEC) 최종 확인.

## 사용자에게 받을 것 (배포 당일)
- OCI 리전, 서버 사양, SSH 접속(사용자가 직접 연결해 주거나, 배포 전용 키를 만들어 서버에 등록)
- 운영 `.env` 값 입력(서버에서 직접)
- GitHub 저장소 Secrets 등록(`DEPLOY_*`)

## 실제 적용 (2026-12-10)
- 서버: OCI **ap-osaka-1**(일본), A1.Flex ARM 2코어/11GB, Ubuntu 24.04. 다른 서비스(메일, 다른 사이트, PostgreSQL·Caddy)와 같이 쓰는 서버라 기존 설정은 건드리지 않고 추가만 했다. 한국 리전이 아니므로 SPEC 결정 1과 다르다(데이터센터 probe는 통과).
- 앱: `/srv/buildup/{repo,releases,current,shared,logs}`, systemd `buildup.service`(`next start -p 3500 -H 127.0.0.1`, User=ubuntu).
- Caddy: `/etc/caddy/sites/fc-buildup.kro.kr.caddy`(기존 Caddyfile이 `sites/*.caddy`를 import). Let's Encrypt 인증서 발급 확인.
- DB: 기존 PostgreSQL 16에 `buildup` DB, 계정 `buildup`(앱, 소유자)·`collector`(분산 수집). 비밀번호는 `/srv/buildup/shared/db_*.pw`(권한 600). `pg_hba.conf`에 `host buildup collector 100.64.0.0/10 scram-sha-256` 추가.
- 운영 `.env`: `/srv/buildup/shared/.env`. `NEXON_API_KEY`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `ADMIN_EMAILS`는 사용자가 직접 넣는다(넣은 뒤 `sudo systemctl restart buildup`).
- 수동 배포: 서버에서 `bash /srv/buildup/deploy.sh origin/main`.
- 릴리스 배포: `.github/workflows/deploy.yml` → 서버 `/srv/buildup/deploy-entry.sh`(배포 키는 `authorized_keys`의 `command=`로 이 스크립트만 실행, `v`로 시작하는 태그만 받음).
