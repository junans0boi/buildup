#!/usr/bin/env bash
# 운영 서버에서 실행한다(docs/deploy-plan.md). 사용: scripts/deploy.sh [git ref, 기본 origin/main]
# 새 릴리스 폴더에 받아 설치·마이그레이션·빌드한 뒤 current 링크를 바꾸고 재시작한다. 확인 실패 시 이전 릴리스로 되돌린다.
set -euo pipefail
REF="${1:-origin/main}"
ROOT=/srv/buildup
PORT=3500

cd "$ROOT/repo"
git fetch -q --tags --force origin
SHA=$(git rev-parse --short "$REF^{commit}")
DIR="$ROOT/releases/$(date +%Y%m%d%H%M%S)-$SHA"
mkdir -p "$DIR"
git archive "$SHA" | tar -x -C "$DIR"
ln -sfn "$ROOT/shared/.env" "$DIR/.env"

cd "$DIR"
corepack pnpm install --frozen-lockfile
corepack pnpm db:migrate   # 마이그레이션은 추가만 한다(이전 릴리스와 같이 돌아도 안전)
corepack pnpm build
# 사이트는 sudo 없는 buildup 계정으로 돈다(buildup.service.d/hardening.conf). 실행 중 쓰는 곳은 .next/cache뿐
mkdir -p .next/cache && sudo chown -R buildup:buildup .next/cache

PREV=$(readlink "$ROOT/current" || true)
ln -sfn "$DIR" "$ROOT/current"
sudo systemctl restart buildup

for _ in $(seq 1 30); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$PORT/"; then
    echo "배포 완료: $SHA"
    ls -1dt "$ROOT"/releases/*/ | tail -n +4 | xargs -r sudo rm -rf   # 최근 3개만 남긴다
    exit 0
  fi
  sleep 2
done

echo "확인 실패: $SHA. 이전 릴리스로 되돌린다." >&2
if [ -n "$PREV" ]; then ln -sfn "$PREV" "$ROOT/current"; sudo systemctl restart buildup; fi
exit 1
