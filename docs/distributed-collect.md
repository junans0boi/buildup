# 데이터센터 분산 수집 (기기 5대)

넥슨 데이터센터 선수 능력치(`POST /datacenter/PlayerAbility`)를 여러 기기가 나눠 받는다. 모든 기기는 Tailscale로 A의 PostgreSQL 하나에 붙어 같은 큐를 쓴다. 실행은 사람이 직접 한다.

| 기기 | 무엇 | 역할 |
|---|---|---|
| A | MacBook Pro M4 | DB, 큐 채우기(seed), 플래그 끄기, 워커 |
| B | MacBook Pro M1 | 워커 |
| C | Lenovo 노트북(Windows) | 워커 |
| D | Windows PC | 워커 |
| E | OCI 서버 | probe 확인 뒤 워커 |

규칙(코드가 강제함, `src/lib/datacenter/worker.ts`)
- 기기마다 요청 간격 3초 이상, 하루 상한 기본 2,000회(`--max=`로 조정). 하루는 한국 시간 기준이고 `datacenter_request_log`로 센다.
- 한 기기라도 차단(403·429·리다이렉트·캡차·빈 응답), 형식 변경, 크게 느려짐(같은 기기의 최근 3건 중 2건이 최근 20건 중앙값의 5배 이상이면서 2초 이상, 또는 30초 무응답)을 만나면 **전역 중지 플래그**를 켠다. 모든 기기가 요청 전마다 이 플래그를 보고 멈춘다.
- 플래그는 사람이 `pnpm collect:dc:clear-stop`으로만 끈다. 자동 재시도는 없다. 프록시·IP 변경·쿠키 위조·캡차 처리도 하지 않는다(SPEC 결정 6).
- 그 기기만의 네트워크 오류(와이파이 끊김 등)는 그 기기만 멈춘다.
- 요청마다 기기·시각·spid·상태 코드·크기·응답 시간·결과를 DB(`datacenter_request_log`)와 그 기기의 `.cache/logs/datacenter-<기기>-YYYY-MM-DD.log`에 남긴다.
- 큐 순서: 랭커 카드 → 최근 3시즌(`meta_class` 이름 앞 두 자리 연도) → 나머지. 이미 받은 카드는 완료로 친다. 10분 넘게 진행 중인 카드는 다른 기기가 다시 가져간다.

## 1. A에서 PostgreSQL을 Tailscale에만 열기

설정 파일은 직접 고친다. 아래 경로는 Homebrew PostgreSQL 16 기준이다. 정확한 경로는 `psql buildup -Atc "show config_file" -c "show hba_file"`로 확인한다.

1. A의 Tailscale 주소를 확인한다.
   ```bash
   tailscale ip -4
   ```
   예시로 `100.101.102.103`이라고 하자. 아래에서 이 값을 자기 주소로 바꾼다.

2. `postgresql.conf`에서 localhost와 Tailscale 주소에서만 받게 한다. `*`(모든 주소)는 쓰지 않는다. 그러면 같은 와이파이 기기에서도 열린다.
   ```
   listen_addresses = 'localhost,100.101.102.103'
   ```

3. `pg_hba.conf` 끝에 tailnet 대역에서 수집 전용 사용자만 비밀번호로 받는 줄을 넣는다.
   ```
   # 분산 수집: Tailscale(100.64.0.0/10)에서 collector 사용자만
   host    buildup    collector    100.64.0.0/10    scram-sha-256
   ```

4. 수집 전용 사용자를 만들고 필요한 표에만 권한을 준다. 비밀번호는 `\password`로 입력한다. 명령줄에 쓰지 않아야 셸 기록에 남지 않는다.
   ```bash
   psql buildup
   ```
   ```sql
   create role collector login;
   \password collector
   grant connect on database buildup to collector;
   grant usage on schema public to collector;
   grant select, update on datacenter_queue to collector;
   grant select, insert on datacenter_stop, datacenter_request_log to collector;
   grant select, insert, update on datacenter_player to collector;
   grant insert on collect_log to collector;
   grant usage on sequence datacenter_stop_id_seq, datacenter_request_log_id_seq, collect_log_id_seq to collector;
   ```
   collector는 플래그를 켜기만 하고 끄지는 못한다(`datacenter_stop` update 권한 없음). 끄기는 A에서 소유자 계정으로 한다.

5. PostgreSQL을 다시 시작하고 확인한다.
   ```bash
   brew services restart postgresql@16
   ```
   ```bash
   psql buildup -Atc "show listen_addresses"
   ```
   Tailscale이 켜지기 전에 PostgreSQL이 먼저 켜지면 100.x 주소를 못 잡아 시작에 실패한다. 그때는 Tailscale을 켠 뒤 다시 시작한다.

6. 다른 기기에서 접속을 시험한다(비밀번호를 물어본다).
   ```bash
   psql "postgres://collector@100.101.102.103:5432/buildup" -c "select count(*) from datacenter_queue"
   ```
   psql이 없는 기기는 아래 3단계의 `pnpm collect:dc:status`로 확인해도 된다.

## 2. 각 기기 준비

모든 기기에 Tailscale을 설치하고 같은 tailnet에 로그인해 둔다.

### macOS (A, B)
```bash
brew install node
```
```bash
npm install -g pnpm@12.15.0
```
```bash
git clone https://github.com/junans0boi/buildup.git
```
```bash
cd buildup && pnpm install --frozen-lockfile
```

### Windows (C, D) — PowerShell
```powershell
winget install OpenJS.NodeJS.LTS
winget install Git.Git
```
PowerShell을 새로 연 뒤:
```powershell
npm install -g pnpm@12.15.0
git clone https://github.com/junans0boi/buildup.git
cd buildup
pnpm install --frozen-lockfile
```

### Linux (E, OCI)
배포판 패키지의 Node가 오래됐으면 nodejs.org의 LTS를 설치한다. 그다음은 macOS와 같다(`npm install -g pnpm@12.15.0`, clone, `pnpm install --frozen-lockfile`).

### `.env` 만들기 (모든 기기)
저장소 폴더에 `.env` 파일을 만든다. `.env`는 `.gitignore`에 있어 저장소에 올라가지 않는다. 비밀번호를 채팅·문서·커밋에 쓰지 않는다.
```
DATABASE_URL=postgres://collector:<비밀번호>@100.101.102.103:5432/buildup
COLLECTOR_NAME=B-m1
```
- `COLLECTOR_NAME`은 기기마다 다르게, 영문·숫자·`-`·`_`로 쓴다. 예: `A-m4`, `B-m1`, `C-lenovo`, `D-winpc`, `E-oci`.
- 비밀번호에 `@ : / ? #` 같은 문자가 있으면 URL 인코딩한다(`@` → `%40`).
- A는 기존 `.env.local`의 `DATABASE_URL=postgres:///buildup`(소유자 계정)을 그대로 쓰고 `COLLECTOR_NAME=A-m4`만 더한다.

## 3. 실행 순서

1. **A: 마이그레이션과 큐 채우기**(넥슨에 요청하지 않음)
   ```bash
   pnpm db:migrate
   ```
   ```bash
   pnpm collect:dc:seed
   ```
   `meta_player`가 최신이어야 새 카드가 들어간다(`pnpm collect:meta`). 다시 돌려도 진행 중·완료 상태는 그대로 두고 우선순위만 고친다.

2. **E(OCI): 해외 리전이면 probe 먼저.** 해외 IP를 막는지 카드 1장(요청 2회)으로 본다. DB는 쓰지 않는다.
   ```bash
   pnpm collect:datacenter:probe
   ```
   두 줄 모두 `200`이고 "멈춤"이 없을 때만 워커를 돌린다. 막히면 E는 쓰지 않는다. 다른 기기는 영향이 없다.

3. **각 기기: 워커**. 기기마다 터미널 하나에서 돌린다. 시작 시각을 몇 분씩 엇갈리게 해도 된다.
   ```bash
   pnpm collect:dc:worker
   ```
   하루 상한을 바꾸려면 `pnpm collect:dc:worker --max=1000`. 2,000회면 3초 간격으로 약 1시간 40분 걸린다. 그날 상한을 다 쓰면 끝나고, 다음 날 다시 실행한다. 중간에 Ctrl+C로 꺼도 된다. 가져간 카드는 10분 뒤 다른 기기가 가져간다.

4. **아무 기기: 현황**(넥슨에 요청하지 않음)
   ```bash
   pnpm collect:dc:status
   ```
   기기별 오늘 요청·저장 수, 큐 상태별 수, 중지 플래그, 최근 오류 5건을 보여 준다.

## 4. 멈췄을 때

워커가 `멈춤: ... 전역 중지 플래그를 켰습니다`를 출력하면 모든 기기가 다음 요청 전에 멈춘다.

1. 어느 기기에서 무슨 이유인지 본다: `pnpm collect:dc:status`, 그 기기의 `.cache/logs/datacenter-<기기>-<날짜>.log`.
2. **같은 네트워크에서 바로 다시 돌리지 않는다.** 그날은 끝이다. 다른 기기로 옮겨 이어 받는 것도 우회이므로 하지 않는다.
3. 원인별 판단
   - 403·429·캡차·리다이렉트: 차단으로 본다. SPEC 결정 6대로 데이터센터 수집과 해당 화면을 내리고 Open API 기능만 유지한다. 목요일 정기 점검 시간이었다면 점검 공지를 확인한다.
   - 형식 오류: 넥슨 페이지가 바뀐 것이다. A에서 `pnpm collect:datacenter:probe`로 샘플을 받아 `src/lib/datacenter/parse.ts`를 고친다. 그 카드는 큐에 `failed`로 남는다.
   - 느려짐·30초 무응답: 차단 조짐으로 본다. 최소 하루 쉬고, 다음에는 기기 수나 `--max`를 줄인다.
4. 원인을 확인하고 다시 해도 된다고 판단했을 때만 A에서 플래그를 끈다.
   ```bash
   pnpm collect:dc:clear-stop
   ```
5. 넥슨이 요청하면 수집을 멈추고 `datacenter_player`를 지운다.

## 5. 팀컬러 채우기(재수집, 실행은 사용자 결정)

`datacenter_player.team_colors`(마이그레이션 170)는 그 뒤에 받은 카드만 채워진다. 응답 원본은 저장하지 않아(`datacenter_request_log`는 크기만) 이미 받은 카드는 다시 받아야 한다. 넥슨 요청이 그만큼 다시 생긴다.

1. 운영 DB에 170이 들어갔는지 확인한다(배포 `pnpm db:migrate`가 넣는다). 새 수집기 코드는 이 칼럼에 쓰므로 170 없이 돌리면 저장에서 실패한다. 옛 코드는 칼럼을 건드리지 않아 같이 돌아도 된다.
2. 모든 기기를 새 코드로 바꾼다(옛 코드가 다시 받으면 null로 남는다).
3. 랭커 카드(우선순위 0)만 먼저 되돌린다. `/tier` 팀컬러 보기는 이것만으로 된다.
   ```sql
   update datacenter_queue q set status = 'pending', collector = null, error = null
   from datacenter_player d
   where d.spid = q.spid and q.priority = 0 and q.status = 'done' and d.team_colors is null;
   ```
4. 나머지는 하루 상한 안에서 우선순위 1, 2 순으로 같은 문장(`q.priority = 1` …)을 돌린다.
5. 남은 수 확인: `select count(*) from datacenter_player where team_colors is null;`

## 6. 카드 정보 채우기(리그·클럽·국적·출생·체격·개인기·명성)

마이그레이션 200의 칼럼도 그 뒤에 받은 카드만 채워진다. 요청 수·간격·하루 상한은 그대로다.

1. 운영 DB에 200이 들어갔는지 먼저 확인한다. 새 수집기 코드는 이 칼럼과 `datacenter_league`·`datacenter_club`·`datacenter_nation`에 쓰므로 200 없이 돌리면 저장에서 실패하고 그 기기가 멈춘다.
2. 모든 기기를 새 코드로 바꾼다.
3. A에서 `pnpm collect:dc:seed`. 받은 카드 중 `birth`·`skill_move`·`nation_id`가 모두 빈 카드를 우선순위 4(맨 뒤)로 되돌린다. 새 카드(0~2)와 팀컬러 대표 카드(3)가 먼저 나간다. seed를 다시 돌려도 남은 카드만 다시 4로 잡힌다.
4. 리그 이름은 응답에 없어 `datacenter_league.name`이 비어 있다. 필터에는 "리그 19 (대표 클럽)"으로 보인다. 이름을 알면 사람이 채운다.
5. 대륙은 국적 이름으로 정한다(`src/lib/player/continent.ts`). 빠진 국적 확인: `select * from datacenter_nation where continent is null;`
