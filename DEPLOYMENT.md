# Deployment (Railway) — nothing has been deployed
## Railway Free plan — verify before relying on it
Checked Dec 2026 (https://docs.railway.com/pricing/plans, https://docs.railway.com/websites): static **Websites** are free on every plan (25 MiB/file, 1 GiB/release, one custom domain). The Free plan lists a $1/month usage credit and 1 vCPU / 0.5 GB per service (some Railway pages say $5 — sources conflict). An always-on NestJS service **plus** PostgreSQL may exceed a $1 credit; confirm real cost before launch, or accept the Hobby plan. Re-check limits at signup.

## Steps
1. **Postgres**: Railway → New → Database → PostgreSQL. Copy `DATABASE_URL` to the API service.
2. **API service**: New → GitHub repo → root directory `/`, config `apps/api/railway.json` (build `npm ci && npm run build -w @rft/api`; start `npm run start:prod -w @rft/api`, which runs `prisma migrate deploy` first; health `/api/health`). Set variables from ENVIRONMENT_VARIABLES.md.
3. **First admin** (Railway shell on the API service): `ADMIN_EMAIL=… ADMIN_NAME=Pooja ADMIN_PASSWORD='…' npm run seed:admin -w @rft/api` (roles are created by migrations).
4. **Frontend**: Railway Website (static) from `apps/web`, build `npm ci && npm run build -w @rft/web`, output `dist`, SPA fallback to `index.html`, env `VITE_API_URL=https://<api-domain>`. Set API `FRONTEND_URL`, `CORS_ORIGINS`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none` (different domains) — or put both under one custom domain and use `lax`.
5. **Resend**: create account, verify a sending domain, create API key → `RESEND_API_KEY`, set `MAIL_FROM`.
6. **R2**: create a **private** bucket, an API token with Object Read & Write scoped to it; add a bucket CORS rule allowing `PUT` from the frontend origin with `Content-Type`. Set the four `R2_*` vars.
7. **GitHub Actions**: add secrets; `daily-jobs.yml` (02:30 UTC) calls `/api/jobs/daily` with retries; `backup.yml` weekly `pg_dump` to a private R2 bucket; `ci.yml` runs all checks.
## Migrations
`prisma migrate deploy` runs on every API start. Never edit applied migrations; add new ones. Destructive changes need explicit approval.
## Backup & restore
- Backup: `DATABASE_URL=… ./scripts/backup.sh` (custom-format dump).
- Restore test (run before launch and quarterly): `SOURCE_URL=… SCRATCH_ADMIN_URL=postgresql://user@host/postgres ./scripts/restore-test.sh` — restores to a scratch DB, compares row counts, confirms the append-only trigger survived. Verified locally on this build.
- Real restore: `pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" backup.dump`.
- Also enable Railway's own Postgres backups if the plan offers them.
