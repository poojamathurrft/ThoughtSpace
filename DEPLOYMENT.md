# Deployment (Railway) — nothing has been deployed
## Railway Free plan (confirmed from Railway's plan page, Dec 2026)
- $0/month, **$5 monthly usage credit**; first 30 days trial has higher limits.
- Services **wake on request** (cold start of a few seconds after idle). The daily-jobs workflow retries to cover this.
- Up to 1 vCPU / 0.5 GB RAM per service; **0.5 GB volume** (ample for this app's data; receipts live in object storage, not Postgres).
- Static websites are always on (Railway CDN). No credit card required.
- Watch the credit in the Railway dashboard. If Postgres + API exceed $5/month, upgrade or reduce usage. Re-check limits at signup; they change.

## Steps
1. **Postgres**: Railway → New → Database → PostgreSQL. Copy `DATABASE_URL` to the API service.
2. **API service**: New → GitHub repo → root directory `/`, config `apps/api/railway.json` (build `npm ci && npm run build -w @rft/api`; start `npm run start:prod -w @rft/api`, which runs `prisma migrate deploy` first; health `/api/health`). Set variables from ENVIRONMENT_VARIABLES.md.
3. **First admin** (Railway shell on the API service): `ADMIN_EMAIL=… ADMIN_NAME=Pooja ADMIN_PASSWORD='…' npm run seed:admin -w @rft/api` (roles are created by migrations).
4. **Frontend**: Railway Website (static) from `apps/web`, build `npm ci && npm run build -w @rft/web`, output `dist`, SPA fallback to `index.html`, env `VITE_API_URL=https://<api-domain>`. Set API `FRONTEND_URL`, `CORS_ORIGINS`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none` (different domains) — or put both under one custom domain and use `lax`.
5. **Resend**: create account, verify a sending domain, create API key → `RESEND_API_KEY`, set `MAIL_FROM`.
6. **Backblaze B2**: create a **private** bucket and an application key scoped to it (read and write). Add a CORS rule allowing `PUT` and `GET` from the frontend origin with `Content-Type`. Set the five `S3_*` vars (endpoint looks like `https://s3.us-west-004.backblazeb2.com`).
7. **GitHub Actions**: add secrets; `daily-jobs.yml` (02:30 UTC) calls `/api/jobs/daily` with retries; `ci.yml` runs all checks.
## Migrations
`prisma migrate deploy` runs on every API start. Never edit applied migrations; add new ones. Destructive changes need explicit approval.
## Backup & restore
- **Scheduled backup (inside Railway, private network):** a cron service built from `backup/Dockerfile` runs `backup/run-backup.sh` weekly (`0 3 * * 0`). It dumps Postgres over `postgres.railway.internal`, checks the dump, uploads it to a Railway Bucket under `db/`, and keeps the newest 12. Variables on that service: `DATABASE_URL` (reference the Postgres private URL), `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, optional `S3_REGION`, `BACKUP_KEEP`. No public database address is needed.
- Manual backup: `DATABASE_URL=… ./scripts/backup.sh` (custom-format dump).
- Restore test (run before launch and quarterly): `SOURCE_URL=… SCRATCH_ADMIN_URL=postgresql://user@host/postgres ./scripts/restore-test.sh` — restores to a scratch DB, compares row counts, confirms the append-only trigger survived. Verified locally on this build.
- Real restore: `pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" backup.dump`.
- Railway's built-in Postgres backups need a paid plan, so the cron service above is the backup.
