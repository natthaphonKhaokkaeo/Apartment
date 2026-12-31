#!/usr/bin/env bash
# Encrypted copy of the production database and uploaded pictures, kept 14 days on this host.
# Installed as /usr/local/sbin/apartment-backup by infra/deploy-production.sh. Restore: docs/PRODUCTION.md
set -euo pipefail
umask 077
DIR=/var/backups/apartment; KEY=/etc/apartment/backup.key; STAMP=$(date -u +%Y%m%dT%H%M%SZ)
install -d -m 0700 "$DIR"
exec 9>/run/lock/apartment-backup.lock; flock -w 120 9 || { echo "another backup is running" >&2; exit 3; }
seal(){ gpg --batch --yes --quiet --pinentry-mode loopback --symmetric --cipher-algo AES256 --passphrase-file "$KEY" -o "$1"; }
open(){ gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$KEY" -d "$1"; }
DB="$DIR/db-$STAMP.dump.gpg"; FILES="$DIR/evidence-$STAMP.tar.gpg"
trap 'rm -f "$DB.part" "$FILES.part"' EXIT
docker exec apartment-db-1 pg_dump -U apartment -d apartment --format=custom --no-owner --no-acl | seal "$DB.part"
# Prove both open before trusting them.
tables=$(open "$DB.part" | docker exec -i apartment-db-1 pg_restore -l | grep -c ' TABLE public ')
[ "$tables" -ge 30 ] || { echo "backup verification failed: $tables tables" >&2; exit 1; }
docker run --rm --network none -v apartment_evidence:/e:ro postgres:16-alpine tar -C /e -cf - . | seal "$FILES.part"
open "$FILES.part" | tar -tf - >/dev/null
mv "$DB.part" "$DB"; mv "$FILES.part" "$FILES"
find "$DIR" -maxdepth 1 -type f \( -name 'db-*.dump.gpg' -o -name 'evidence-*.tar.gpg' \) -mtime +14 -delete
echo "BACKUP_OK $STAMP tables=$tables db=$(du -h "$DB" | cut -f1) evidence=$(du -h "$FILES" | cut -f1)"
