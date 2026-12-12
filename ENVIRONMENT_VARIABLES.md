# Environment variables (API)
See `apps/api/.env.example`. Required: `DATABASE_URL`, `JWT_SECRET` (≥32 chars). Optional: `JWT_EXPIRES_IN`, `FRONTEND_URL`, `CORS_ORIGINS`, `COOKIE_SECURE`, `COOKIE_SAMESITE`, `CRON_SECRET`, `RESEND_API_KEY`, `MAIL_FROM`, `AUTH_RATE_LIMIT`, `PORT`.
Later: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`. Frontend: `VITE_API_URL` only (no secrets).
