# Thoughtspace — Room for Thought platform
Modular monolith: `apps/api` (NestJS 11, Prisma 6, PostgreSQL) and `apps/web` (React 19, Vite, Tailwind 4, Motion). See DESIGN.md for the visual system.

## Run locally
```bash
npm install
cp apps/api/.env.example apps/api/.env      # set DATABASE_URL, JWT_SECRET (≥32 chars)
cd apps/api && npx prisma migrate deploy    # schema + seeded roles/defaults
ADMIN_EMAIL=you@example.com ADMIN_NAME=Pooja ADMIN_PASSWORD='long-password' npm run seed:admin
npm run start:dev                           # API  → http://localhost:3000/api  (docs: /api/docs)
cd ../web && npm run dev                    # Web  → http://localhost:5173 (proxies /api)
```
Without `RESEND_API_KEY` emails are logged and skipped (invite links then must be re-sent after configuring). Without S3_* vars, uploads return 503.

## Checks
```bash
cd apps/api && npm run typecheck && npm run lint && npm test && npm run test:e2e   # needs TEST_DATABASE_URL, migrated
cd apps/web && npm run typecheck && npm run lint && npm test && npm run build
npx playwright test --trace off                                                    # browser e2e + axe accessibility (needs E2E_DATABASE_URL)
```
Docs: ARCHITECTURE · DATABASE · API · SECURITY · DEPLOYMENT · ENVIRONMENT_VARIABLES · IMPLEMENTATION_STATUS · DESIGN.
