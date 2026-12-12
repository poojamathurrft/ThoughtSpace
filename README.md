# Room for Thought — People, Projects & Growth Platform

Modular monolith: `apps/api` (NestJS + Prisma + PostgreSQL), `apps/web` (React + Vite, Phase 1 next).

## Run locally
```bash
npm install
cp apps/api/.env.example apps/api/.env     # edit values
cd apps/api
npx prisma migrate deploy                  # applies schema + seeds roles
ADMIN_EMAIL=you@example.com ADMIN_NAME=Pooja ADMIN_PASSWORD='long-password' npm run seed:admin
npm run start:dev                          # http://localhost:3000/api, docs at /api/docs
```
## Quality gates
```bash
cd apps/api && npm run typecheck && npm run lint && npm run test:e2e
```
E2E tests need a PostgreSQL test DB: set `TEST_DATABASE_URL`, run `prisma migrate deploy` against it first.

See ARCHITECTURE.md, DATABASE.md, API.md, SECURITY.md, DEPLOYMENT.md, ENVIRONMENT_VARIABLES.md, IMPLEMENTATION_STATUS.md.
