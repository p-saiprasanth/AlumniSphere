# API Reference

Base URL: `http://localhost:5000/api` (development) or `https://<your-backend>/api` (production).  
Protected routes require `Authorization: Bearer <accessToken>`. Cookie-authenticated routes (`/refresh`, `/logout`, `/logout-all`) require `X-Requested-With: AlumniSphere` (or matching `X-CSRF-Token`) and an allowed `Origin`.

## Health

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/health` | Public | Service status, uptime, and MongoDB connection state (`200` connected, `503` degraded). |

## Authentication (`/api/auth`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `POST` | `/api/auth/register` | Public + Turnstile (opt.) | Register `student` or `alumni` (`403` for `admin`). Returns `{ token, accessToken, csrfToken, verificationEmailSent, user }` and sets `as_refresh` cookie. |
| `POST` | `/api/auth/login` | Public + Turnstile (opt.) | Authenticate with `{ email, password, rememberMe, turnstileToken? }`. Returns access JWT + sets `as_refresh` & `as_csrf` cookies. |
| `POST` | `/api/auth/refresh` | Cookie + CSRF | Atomic rotation of `as_refresh` cookie. Returns new access JWT (`409 REFRESH_RACE` inside 5s concurrent tab window; `401` on reuse/expiry). |
| `POST` | `/api/auth/logout` | Cookie + CSRF | Revokes current refresh token family and clears cookies. |
| `POST` | `/api/auth/logout-all` | Bearer + CSRF | Revokes all refresh tokens, increments `tokenVersion`, disconnects all active sockets. |
| `POST` | `/api/auth/verify-email` | Public | Verifies email with single-use `{ token }`. |
| `POST` | `/api/auth/resend-verification` | Public + Turnstile (opt.) | Sends new verification email (`60s` cooldown; generic `200` response). |
| `POST` | `/api/auth/forgot-password` | Public + Turnstile (opt.) | Requests password reset email (generic `200` response). |
| `POST` | `/api/auth/reset-password` | Public | Resets password using single-use `{ token, newPassword }`, revokes all sessions & sockets. |
| `GET` | `/api/auth/me` | Bearer | Returns authenticated user profile. |
| `PUT` | `/api/auth/change-password` | Bearer | Updates password, bumps `tokenVersion`, revokes other sessions, rotates current session. |

## Users & Admin (`/api/users`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/users` | Bearer | Paginated directory search with caller-scoped relationship statuses (public projection only). |
| `GET` | `/api/users/:id` | Bearer | Public profile view (or full self view). |
| `PUT` | `/api/users/profile` | Bearer | Update own profile fields. |
| `GET` | `/api/users/recommendations` | Bearer | Skill-based alumni recommendations with relationship statuses. |
| `GET` | `/api/users/leaderboard` | Bearer | Top alumni leaderboard (public fields only). |
| `GET` | `/api/users/stats` | Bearer | Dashboard statistics for authenticated user. |
| `GET` | `/api/users/trending-skills` | Bearer | Most common skills across profiles. |
| `GET` | `/api/users/admin/users` | Admin | Search and filter all users with counts. |
| `PUT` | `/api/users/admin/:id/role` | Admin | Update role (blocks last-admin demotion; logs `AdminAuditLog`). |
| `DELETE` | `/api/users/admin/:id` | Admin | Cascade-delete user, tokens, and relationships; disconnects sockets; logs `AdminAuditLog`. |

## Connections (`/api/connections`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/connections` | Bearer | List user's accepted connections. |
| `POST` | `/api/connections/request` | Bearer | Send connection request. |
| `GET` | `/api/connections/requests` | Bearer | List sent/received connection requests. |
| `PUT` | `/api/connections/respond/:id` | Bearer | Accept or reject incoming request. |
| `DELETE` | `/api/connections/request/:id` | Bearer | Cancel pending sent request. |
| `DELETE` | `/api/connections/:userId` | Bearer | Remove connection. |

## Mentorship (`/api/mentorship`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `POST` | `/api/mentorship` | Bearer | Send mentorship request. |
| `GET` | `/api/mentorship` | Bearer | List requests (`all`, `sent`, `received`). |
| `PUT` | `/api/mentorship/:id` | Bearer | Accept or reject mentorship request. |

## Messages (`/api/messages`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/messages/conversations` | Bearer | List active conversations with unread counts. |
| `GET` | `/api/messages/:userId?page=&limit=` | Bearer | Paginated messages (newest-first fetch, returned chronologically). |
| `POST` | `/api/messages` | Bearer | Send text message (REST fallback; unsafe inline attachments rejected with `400`). |

## Opportunities (`/api/opportunities`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/opportunities` | Bearer | Search and filter opportunities. |
| `POST` | `/api/opportunities` | Alumni / Admin | Create opportunity. |
| `DELETE` | `/api/opportunities/:id` | Poster / Admin | Delete opportunity. |
| `PUT` | `/api/opportunities/:id/save` | Bearer | Bookmark or unsave opportunity. |
| `PUT` | `/api/opportunities/:id/apply` | Bearer | Apply to opportunity. |

## Notifications (`/api/notifications`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/notifications` | Bearer | List authenticated user's notifications. |
| `PUT` | `/api/notifications/:id/read` | Bearer | Mark own notification read (`404` on non-owned/missing). |
| `PUT` | `/api/notifications/read-all` | Bearer | Mark all own notifications read. |

## Private Storage Uploads (`/api/uploads`)

Returns `503` safely if Cloudflare R2 environment variables are not configured.

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/uploads/status` | Bearer | Returns `{ configured, provider, missingEnvCount, attachmentsEnabled, malwareScanning }`. |
| `POST` | `/api/uploads/avatar` | Bearer | Raw binary upload (`image/jpeg`, `image/png`, `image/webp`, max `2 MB`, magic-byte verified). |
| `POST` | `/api/uploads/attachment` | Bearer | Raw binary upload (`jpeg`, `png`, `webp`, `application/pdf`, max `5 MB`, magic-byte verified). |
| `GET` | `/api/uploads/signed-url?key=` | Bearer | Short-lived (`300s`) download URL. Allowed only for owner, admin, or verified conversation participant (`403` otherwise). |
| `DELETE` | `/api/uploads` | Bearer | Delete object (`{ key }`; owner or admin only). |
