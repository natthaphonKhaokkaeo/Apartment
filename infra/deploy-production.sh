#!/usr/bin/env bash
# Builds the committed code and puts it on https://apartme.makmarket.io.
#   infra/deploy-production.sh             deploy the current commit
#   infra/deploy-production.sh <release>   go back to an image that is still on this host (database is not rolled back)
set -euo pipefail
cd "$(dirname "$0")/.."
(( EUID == 0 )) || { echo "root required" >&2; exit 2; }
[ -s /etc/apartment/production.env ] || { echo "run infra/production-secrets.sh first" >&2; exit 2; }
export RELEASE="${1:-}"
dc(){ docker compose -f compose.production.yml "$@"; }
if [ -z "$RELEASE" ]; then
  [ -z "$(git status --porcelain)" ] || { echo "commit first: a release must match a commit" >&2; exit 2; }
  RELEASE=$(git rev-parse --short=12 HEAD)
  dc build api web
  if docker inspect apartment-db-1 >/dev/null 2>&1; then infra/backup-production.sh; fi
  dc run --rm migrate
else
  docker image inspect "apartment-api:$RELEASE" "apartment-web:$RELEASE" >/dev/null
fi
echo "previous: $(docker inspect apartment-api-1 --format '{{.Config.Image}}' 2>/dev/null || echo none)"
dc up -d --wait --wait-timeout 90 db api web
dc up -d scanner
docker exec apartment-web-1 wget -qO- http://127.0.0.1:8080/readyz | grep -q '"ok":true'
install -m 0700 infra/backup-production.sh /usr/local/sbin/apartment-backup
install -m 0644 infra/systemd/apartment-production-backup.{service,timer} /etc/systemd/system/
systemctl daemon-reload; systemctl enable --now apartment-production-backup.timer >/dev/null 2>&1
echo "DEPLOYED $RELEASE"
