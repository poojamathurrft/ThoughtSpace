# Deployment (draft — nothing deployed; verify Railway limits first)
1. Railway: create project; add PostgreSQL; add API service from repo (root `apps/api`, build `npm run build`, start `npm run start:prod`); set env vars.
2. First admin: run `npm run seed:admin` with `ADMIN_*` vars via Railway shell.
3. Frontend static service (Phase 1 web) with `VITE_API_URL`.
4. GitHub Actions cron + backups: Phase 7.
