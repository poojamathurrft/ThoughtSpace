# Security
Implemented: Argon2id hashing; HttpOnly SameSite cookie JWT; per-request user re-check (deactivation/tokenVersion); global auth + role guards (deny by default, `@Public()` opt-out); Zod validation; helmet; CORS allowlist; throttling (global 300/min, auth 10/min/IP, `AUTH_RATE_LIMIT`); hashed single-use invite/reset tokens; no user enumeration on forgot-password; audit log for user admin actions; Swagger disabled in production; env validated at boot.
Planned: ownership checks per resource (P2+), private notes only in admin-only controllers, R2 signed URLs + MIME/size limits, CSRF review for `SameSite=None`, cron secret, dependency audit in CI.
Risks: cross-site cookies (see ARCHITECTURE), free-tier sleep during cron, secrets only via env.
