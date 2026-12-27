# Deployment Guide

Target architecture: **Vercel** (frontend) + **Render** (backend & Socket.IO) + **MongoDB Atlas** (database).

## 1. MongoDB Atlas

1. Create a MongoDB Atlas cluster and database user.
2. Allow network access from Render outbound IPs (or `0.0.0.0/0` where required).
3. Copy the `mongodb+srv://...` URI for `MONGO_URI`.

## 2. Backend (Render)

Use `render.yaml` at the repository root (`rootDir: backend`, build: `npm ci --omit=dev`, start: `npm start`, health check: `/api/health`).

### Required Environment Variables

| Variable | Value |
|----------|-------|
| `NODE_ENV` | `production` |
| `MONGO_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Cryptographically random secret (≥32 chars) |
| `ACCESS_TOKEN_EXPIRE` | `15m` |
| `CORS_ORIGIN` | Exact HTTPS frontend origin (no wildcards, no localhost) |
| `APP_URL` | Exact HTTPS frontend origin (used in email links) |
| `COOKIE_SAMESITE` | `lax` (recommended w/ shared custom parent domain) or `none` (cross-origin `*.vercel.app` ↔ `*.onrender.com`) |

### Optional External Services

| Service | Backend Variables | Frontend Variables |
|---------|-------------------|--------------------|
| Resend (Email) | `RESEND_API_KEY`, `EMAIL_FROM` | — |
| Cloudflare Turnstile | `TURNSTILE_SECRET_KEY`, `TURNSTILE_EXPECTED_HOSTNAMES` | `VITE_TURNSTILE_SITE_KEY` |
| Cloudflare R2 | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | — |
| Sentry | `SENTRY_DSN`, `SENTRY_TRACES_SAMPLE_RATE` | `VITE_SENTRY_DSN`, `VITE_SENTRY_TRACES_SAMPLE_RATE` |

Never place backend secret keys in `VITE_*` frontend variables.

## 3. Frontend (Vercel)

1. Import the GitHub repository into Vercel (Root Directory `.` using root `vercel.json`, or `frontend` using `frontend/vercel.json`).
2. Both configs apply SPA rewrites and HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).
3. Set:
   - `VITE_API_URL=https://<your-backend>/api`
   - `VITE_SOCKET_URL=https://<your-backend>`

## 4. Recommended Same-Site Auth Configuration

- **Preferred:** Map custom subdomains sharing a parent domain (`https://app.yourdomain.com` on Vercel ↔ `https://api.yourdomain.com` on Render) and set `COOKIE_SAMESITE=lax`. Refresh cookies stay first-party `HttpOnly; Secure; SameSite=Lax`, avoiding Safari ITP blocking while preserving full `wss://` Socket.IO support.
- **Fallback (`*.vercel.app` ↔ `*.onrender.com`):** Set `COOKIE_SAMESITE=none` (`Secure: true` is automatically enforced). Note that strict browser privacy settings may block third-party cookies. Vercel rewrites are not recommended for Socket.IO because Serverless routes do not support long-lived WebSocket upgrades.
