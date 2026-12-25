# Production: https://apartme.makmarket.io

Separate from the DEV site (`apartme.makemarket.space`, another server, its own database). No data was copied between them.

| What | Where |
|---|---|
| Compose file | `compose.production.yml`, project `apartment` |
| Images | `infra/production.Dockerfile` (API runs as user `node`, web as `nginx`, both read-only) |
| Settings and secrets | `/etc/apartment/` on the server, root only, made by `infra/production-secrets.sh` |
| Data | volumes `apartment_pg` (database) and `apartment_evidence` (pictures) |
| Backups | `/var/backups/apartment`, encrypted, daily 03:25 Bangkok, 14 days, **same server only** |

## Deploy
```bash
infra/production-secrets.sh        # first time only
infra/deploy-production.sh         # current commit: build, backup, migrate, start, check
infra/deploy-production.sh <old>   # previous release; its name is printed by every deploy
```
Going back does not undo migrations. Migrations must therefore stay compatible with the release before them.

## Settings the owner must supply (`/etc/apartment/production.env`)
1. `LINE_CHANNEL_ID`, `VITE_LIFF_ID`: a LINE Login channel and a LIFF app whose endpoint is `https://apartme.makmarket.io/`, scopes `openid` and `profile`. Until then the public page says login is not open.
2. `SUPER_ADMIN_LINE_USER_ID`: the first administrator, needed to approve utility rates and plan requests.
3. `BILLING_PROMPTPAY_ID`, `BILLING_PROMPTPAY_NAME`: where customers pay for plans. Without them no QR is shown.
4. `SUPPORT_CONTACT`: shown on the public page (optional).

Then run `infra/deploy-production.sh` again. No rebuild of the web is needed for a new LIFF ID: the page reads it from `GET /v1/public/config`.

LINE messages stay off: `LINE_OUTBOUND_MODE=disabled` and no worker service exists in the production file.

## Restore
```bash
K=/etc/apartment/backup.key; F=/var/backups/apartment/db-<stamp>.dump.gpg
gpg --batch --pinentry-mode loopback --passphrase-file $K -d $F | docker exec -i <empty postgres 16> pg_restore -U apartment -d apartment --no-owner
```
Restore into an empty database and compare before replacing anything. Losing `backup.key` makes every backup useless; keep a copy off this server.

## Protection
- Startup fails without a malware scanner, a private picture folder, HTTPS and secure cookies (`apps/api/src/config.ts`).
- Uploads are refused while ClamAV is not answering. It needs a minute or two after a start to load signatures.
- Request limits: Traefik 50/s per visitor; API 90/min per visitor, login 20/min. The API reads the visitor from the entry before the last in `X-Forwarded-For`, so nginx must pass that header unchanged.
- The database network has no way out to the internet and no port is published.
