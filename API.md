# API (prefix `/api`; Swagger at `/api/docs` in non-production)
Errors: `{statusCode,message,errors?[{path,message}]}`. Auth via cookie `rft_session`.
| Method | Path | Access |
|---|---|---|
| GET | /health | public |
| POST | /auth/login | public, throttled |
| POST | /auth/logout | auth |
| GET | /auth/me | auth |
| POST | /auth/accept-invite, /forgot-password, /reset-password | public, throttled |
| GET/POST | /users | admin |
| GET/PATCH | /users/:id | admin |
| POST | /users/:id/deactivate, /reactivate, /resend-invite | admin |
