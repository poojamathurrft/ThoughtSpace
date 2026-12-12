# API (prefix `/api`; Swagger at `/api/docs` outside production)
Auth: HttpOnly cookie `rft_session`. Cookie-authenticated writes must send `X-RFT-CSRF: 1`. Errors: `{statusCode,message,errors?[{path,message}]}`. Dates `YYYY-MM-DD`; money = integer paise.
**A** = admin only · **U** = any signed-in user (row-level rules apply: interns only see their own/shared data).

| Area | Endpoints |
|---|---|
| Auth | POST /auth/login, /logout, /accept-invite, /forgot-password, /reset-password · GET /auth/me |
| Users (A) | GET/POST /users · GET/PATCH /users/:id · POST /users/:id/deactivate · /reactivate · /resend-invite |
| Projects | GET /projects, /projects/:id (members/admin) · A: POST/PATCH /projects, POST/DELETE /projects/:id/members/:userId · GET/POST(A) /entities |
| Tasks | GET/POST /tasks · GET /tasks/:id · A: PATCH /tasks/:id, PUT /tasks/:id/assignees, GET /tasks/recurring · PATCH /tasks/:id/my-progress · POST /tasks/:id/time, /extensions, /comments · A: GET /extensions, POST /extensions/:id/decide · PATCH/DELETE /comments/:id · GET /my/time · GET/POST(A) /task-categories |
| Points | A: POST /points, /points/:id/reverse · GET /points/wallet, /points/ledger/:internId (own or A), /points/leaderboard · rewards: GET /rewards, A: POST/PATCH /rewards, POST /rewards/:id/redeem (U), A: GET /redemptions, POST /redemptions/:id/decide |
| Growth | GET /growth/dimensions, /growth/skills, /growth/settings, /growth/progress/:internId · A: POST/PATCH dimensions, skills · goals & activities: GET/POST/PATCH /goals, /activities (own or A) · assessments: A: POST /assessments, POST /assessments/:id/publish, PATCH draft; GET /assessments |
| Ideas | GET/POST /ideas, GET/PATCH /ideas/:id (status/notes A) · POST /ideas/:id/comments · A: POST/DELETE /ideas/:id/contributors/:userId |
| Feedback | A: POST /feedback, PATCH draft, POST /feedback/:id/publish, GET /feedback/trends/:id · GET /feedback (interns: own published only) · POST /feedback/:id/responses · A: GET/POST /admin-notes |
| Reimbursements | POST /reimbursements · GET /reimbursements, /:id (signed receipt URL) · A: GET /summary, POST /:id/review, /:id/decide, /:id/pay · categories |
| Leave | POST/GET /leave · POST /leave/:id/cancel · A: POST /leave/:id/decide · types |
| Comms | GET /calendar?from&to · A: POST/DELETE /calendar/events · GET/POST(A) /announcements · GET/POST /knowledge, GET /knowledge/:id/download, DELETE · GET /notifications, /unread-count, POST read, read-all · POST /files/upload-url |
| Reports (A) | GET /reports/monthly, /reports/intern/:id, /reports/internship/:id (`format=json|xlsx|pdf`, `month`/`from`/`to`/`projectId`) · PUT /reports/internship/:id/final-assessment |
| Admin | GET /dashboard (role-specific) · GET/PUT /settings(/:key) · GET /audit-logs |
| Jobs | POST /jobs/daily with `X-Cron-Secret` (recurring tasks, deadline reminders, review reminders, monthly-report notice) — idempotent |
