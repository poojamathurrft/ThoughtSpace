# Environment variables
## API (`apps/api/.env.example`)
| Var | Required | Notes |
|---|---|---|
| DATABASE_URL | yes | Railway Postgres URL |
| JWT_SECRET | yes | ≥32 random chars |
| FRONTEND_URL | yes | used in invite/reset links |
| CORS_ORIGINS | yes | comma-separated allowed origins |
| COOKIE_SECURE / COOKIE_SAMESITE | prod | `true` / `none` when frontend and API are on different domains; `lax` for same site |
| CRON_SECRET | yes (prod) | ≥16 chars; GitHub Actions sends it as `X-Cron-Secret` |
| BREVO_API_KEY or RESEND_API_KEY, MAIL_FROM | for email | Brevo is used first if set (transactional API key; `MAIL_FROM` must be a sender verified in Brevo). Without either key, email is skipped and logged |
| ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD | first deploy only | pre-deploy step creates/updates the admin when ADMIN_PASSWORD is set; **remove ADMIN_PASSWORD afterwards** |
| R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET | for uploads | private bucket; without them uploads return 503 |
| AUTH_RATE_LIMIT | no | auth requests/min/IP (default 10) |
| CSRF_PROTECTION | no | leave unset (on); tests only |
## Frontend
`VITE_API_URL` — API origin (empty when proxied). No secrets.
## GitHub Actions secrets
`API_URL`, `CRON_SECRET`, `BACKUP_DATABASE_URL`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ACCOUNT_ID`, `R2_BACKUP_BUCKET`.
