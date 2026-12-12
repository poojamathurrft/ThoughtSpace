# Architecture

## Repository assessment
Repo was empty (no commits). Built from scratch as an npm-workspaces monorepo.

## Shape
Single NestJS modular monolith, one PostgreSQL DB, stateless. No Redis, workers, WebSockets or microservices.
Frontend: static React SPA calling REST (`/api`), polling where needed.

## Module boundaries (backend `src/`)
| Module | Depends on | Status |
|---|---|---|
| config, prisma, audit, mail | — | done |
| auth | prisma, mail, audit | done |
| users | auth | done |
| projects | users | planned P2 |
| tasks (assignments, time, comments, extensions, recurrence) | projects, users | P2 |
| points (ledger), rewards | users, tasks, ideas | P3 |
| growth (skills, goals, activities, assessments), ideas, feedback | users, projects | P4 |
| reimbursements, leave, calendar, announcements, notifications, knowledge, storage(R2) | users | P5 |
| reports (PDF/Excel) | all | P6 |
| jobs (`/jobs/*`, secret-protected, idempotent via `JobRun`) | tasks, notifications | P2/P7 |

Dependency order: identity → projects → tasks → points → growth/ideas/feedback → admin ops → reports → hardening.

## Decisions / deviations
- **NestJS 11, Prisma 6.19** chosen over latest majors (NestJS 12, Prisma 8 RC) for stability and Passport compatibility.
- Auth: JWT in HttpOnly cookie (also accepts Bearer). Custom global guard re-reads the user every request (instant deactivation, `tokenVersion` revocation). Passport is not used yet; the guard replaces `passport-jwt` for simplicity. Can be swapped without API change.
- Validation with Zod pipes; no class-validator.
- Email via Resend HTTPS API (no SDK).
- Roles are rows (`Role`) + `RoleKey` enum so future roles need only a migration, not a redesign.
- Recurring tasks: template `Task` + `RecurrenceRule`; generated instances unique on `(generatedFromId, generatedFor)` → duplicate-proof.
- Scheduled jobs: GitHub Actions cron → `POST /api/jobs/<name>` with `X-Cron-Secret`; `JobRun(job, periodKey)` unique guard. Missed runs catch up on next call.

## Railway Free layout (UNVERIFIED — check current Railway docs/limits before deploying)
3 services: static frontend, NestJS API (`npm run start:prod` runs `prisma migrate deploy`), PostgreSQL. R2 for files, Resend for mail, GitHub Actions for cron. API may sleep; cron calls wake it.

## Assumptions / open decisions
1. Railway Free plan limits and static hosting support not yet verified (no deploy until you approve).
2. Frontend and API on different Railway domains → cookies need `SameSite=None; Secure`. Alternative: custom domain with subdomains.
3. Achievement `threshold` measured on lifetime positive points (simple default; configurable later).
4. Intern-proposed tasks stay `isProposed` until Pooja accepts.
