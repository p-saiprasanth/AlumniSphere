# AlumniSphere

A full-stack MERN alumni networking and mentorship platform connecting students and alumni for networking, mentorship, career opportunities, and real-time messaging.

![React](https://img.shields.io/badge/React-19-51604F) ![Vite](https://img.shields.io/badge/Vite-8-51604F) ![Node.js](https://img.shields.io/badge/Node.js-20%2B-51604F) ![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-51604F) ![Socket.IO](https://img.shields.io/badge/Socket.IO-4-51604F)

## Features

- **Authentication & Session Security:** Student/alumni registration (`403` on public `admin`), 12-round `bcryptjs`, 15m in-memory access JWTs + rotating `HttpOnly` refresh cookies (`as_refresh`), atomic multi-tab refresh (`409 REFRESH_RACE` grace window), family reuse detection, CSRF protection, immediate Socket.IO revocation on `logout-all`/password change/password reset/deletion, and per-account brute-force backoff.
- **Email Verification & Password Recovery:** Optional Resend integration (`/verify-email`, `/forgot-password`, `/reset-password`) using SHA-256 hashed single-use expiring tokens and generic anti-enumeration responses.
- **Directory, Profiles & Connections:** Search/filter alumni directory with caller-scoped relationship statuses, positive field projections, profile editing, and connection request workflows.
- **Mentorship:** Request, filter (`all`, `sent`, `received`), accept, or reject mentorships with automatic bidirectional connections on acceptance.
- **Real-Time Messaging:** Socket.IO messaging with REST fallback, typing indicators, online presence, read receipts, reconnection, and paginated history (`50+` messages). Unsafe inline attachments are rejected.
- **Opportunities & Notifications:** Post, filter, bookmark, and apply to opportunities; real-time synchronized notification badges via shared `NotificationContext` with ownership-scoped `markAsRead`.
- **Admin Dashboard:** Role-protected management panel with search, role updates (last-admin protection), cascading deletion, and append-only `AdminAuditLog`.
- **Optional External Services:** Cloudflare Turnstile (with token reset), Cloudflare R2 private storage (magic-byte validated, `malwareScanning: false`), and Sentry (PII/URL/breadcrumb scrubbing). Inactive safely without credentials.

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md) — stack, database models, authentication flow, and UI design system
- [Security Controls & Limitations](docs/SECURITY.md) — OWASP ASVS 5.0 controls, WebShield review summary, and known limitations
- [API Reference](docs/API_REFERENCE.md) — endpoints, auth requirements, and access rules
- [Deployment Guide](docs/DEPLOYMENT.md) — MongoDB Atlas, Render, Vercel, same-site cookies, and env vars
- [Testing Guide](docs/TESTING.md) — automated test commands and latest verified results

## Quick Start

### Prerequisites
- Node.js `>=20.19.0`
- Local MongoDB (`127.0.0.1:27017`) or MongoDB Atlas URI

### 1. Backend

```bash
cd backend
npm ci
```

Copy `backend/.env.example` to `backend/.env` and set `MONGO_URI`, `JWT_SECRET` (≥32 random chars), and `CORS_ORIGIN=http://localhost:5173`. Then start:

```bash
npm start
```

Optional development seed (refuses to run when `NODE_ENV=production`):

```powershell
$env:ALLOW_DEMO_SEED="true"
$env:DEMO_USER_PASSWORD="<choose-a-strong-dev-password>"
node seed.js --confirm-dev-seed
```

### 2. Frontend

```bash
cd frontend
npm ci
```

Copy `frontend/.env.example` to `frontend/.env`, set `VITE_API_URL=http://localhost:5000/api` and `VITE_SOCKET_URL=http://localhost:5000`, then run:

```bash
npm run dev
```

## Verification

```bash
# Backend unit (8) + security (13) + auth hardening (6)
cd backend && npm test

# Real MongoDB integration (5) & Socket.IO regression (9)
node test-real-mongo-auth.js
node test-socketio-regression.js

# Frontend ESLint & production build
cd ../frontend && npx eslint . && npm run build
```

See [docs/TESTING.md](docs/TESTING.md) for the complete verified test summary and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for Vercel, Render, and Atlas deployment instructions.

## License

Built for academic and portfolio showcase.
