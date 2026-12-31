#!/usr/bin/env bash
# Creates /etc/apartment once, with generated passwords. Never overwrites an existing file and prints no secret.
set -euo pipefail
umask 077
(( EUID == 0 )) || { echo "root required" >&2; exit 2; }
DIR=/etc/apartment; install -d -m 0700 "$DIR"
[ -e "$DIR/backup.key" ] || openssl rand -base64 48 > "$DIR/backup.key"
if [ ! -e "$DIR/postgres.env" ]; then
  [ ! -e "$DIR/production.env" ] || { echo "production.env exists without postgres.env; stop and look" >&2; exit 1; }
  pw=$(openssl rand -hex 32)
  printf 'POSTGRES_PASSWORD=%s\n' "$pw" > "$DIR/postgres.env"
  cat > "$DIR/production.env" <<ENV
DATABASE_URL=postgres://apartment:$pw@db:5432/apartment
# Google sign-in: the public client ID (no secret is used) and the Google address of the first administrator.
GOOGLE_CLIENT_ID=
SUPER_ADMIN_GOOGLE_EMAIL=
# LINE Login channel ID and LIFF ID. Optional. LINE sign-in is offered only when VITE_LIFF_ID is set.
LINE_CHANNEL_ID=not-configured
VITE_LIFF_ID=
# LINE user ID (U...) of the first platform administrator.
SUPER_ADMIN_LINE_USER_ID=
# Where customers pay for a plan. Empty: requests are accepted, no QR is shown.
BILLING_PROMPTPAY_ID=
BILLING_PROMPTPAY_NAME=
SUPPORT_CONTACT=
LINE_OUTBOUND_MODE=disabled
LINE_CHATBOT_MODE=disabled
ENV
fi
chmod 0600 "$DIR"/*
echo "ready: $DIR"
