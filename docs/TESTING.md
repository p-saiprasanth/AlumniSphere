# Testing Guide

## Automated Test Suites

Run from `backend/`:

```bash
# Unit (8) + HTTP security regression (13) + auth hardening (6)
npm test

# Real local MongoDB integration tests (5) — drops temporary DB on completion
node test-real-mongo-auth.js

# Real Socket.IO + MongoDB regression tests (9) — drops temporary DB on completion
node test-socketio-regression.js
```

Run from `frontend/`:

```bash
npx eslint .
npm run build
```

Run production dependency audits in both `backend/` and `frontend/`:

```bash
npm audit --omit=dev
```

## Latest Verified Results (2026-12-27)

| Suite / Check | Result |
|---------------|--------|
| `backend/test-suite.js` | **8 / 8 PASS** |
| `backend/test-security.js` | **13 / 13 PASS** |
| `backend/test-auth-hardening.js` | **6 / 6 PASS** |
| `backend/test-real-mongo-auth.js` (MongoDB `v8.2.6`) | **5 / 5 PASS** |
| `backend/test-socketio-regression.js` (Socket.IO + MongoDB `v8.2.6`) | **9 / 9 PASS** |
| **Total Backend Automated Tests** | **41 / 41 PASS** |
| Frontend ESLint (`npx eslint .`) | **0 errors, 0 warnings** |
| Frontend Production Build (`npm run build`) | **PASS** (main JS `430.87 kB` / `136.92 kB` gzipped, CSS `25.31 kB`) |
| `npm audit --omit=dev` (backend & frontend) | **0 vulnerabilities** |

## Covered Behaviors

- Bcrypt hashing (12 rounds), JWT validation, role guards, admin self-registration block (`403`), last-admin demotion block.
- Notification IDOR (`404`), NoSQL operator rejection (`400`), user field projections, attachment rejection (`400`), legitimate SQL/XSS-like content acceptance, security log redaction, `429` rate limiting, seed production guards.
- Short-lived access JWT (`<=15m`) + `HttpOnly` refresh cookie, CSRF/Origin blocking (`403`), atomic concurrent multi-tab refresh (`[200, 409 REFRESH_RACE]`), reuse detection family kill (`401`), TTL indexes, email verification single-use replay rejection, generic forgot-password & reset-password session revocation, brute-force lockout (`429`), Turnstile fail-closed check, R2 magic-byte & path-traversal checks, Sentry scrubbing.
- Real Socket.IO messaging & persistence, unauthorized `markRead` isolation, reconnect, access JWT expiry (`tokenExpired`), `logout-all` (`forceLogout`), password reset disconnect, suspended & deleted account blocks, R2 unconfigured `503` & unauthorized signed-URL `403`.

## Remaining Post-Deployment Live Checks

- Live HTTPS/WSS smoke test across deployed Vercel and Render origins (desktop `1280×800` and mobile `390×844`).
- Live external service verification once credentials are configured: MongoDB Atlas, Resend email delivery, Cloudflare Turnstile Siteverify, Cloudflare R2 bucket upload/download/delete, and Sentry event ingestion.

## Independent repository verification — 27 December 2026

A fresh checkout of the uploaded source was tested using Node.js 24.24.0 and npm 11.21.3 with isolated dependency caches. Both lockfile installations completed (`npm ci --ignore-scripts --no-audit --no-fund`).

| Check | Independent result |
| --- | --- |
| Unit tests | 8/8 passed |
| HTTP security regression | 13/13 passed |
| Authentication hardening | 6/6 passed |
| Frontend ESLint | Passed |
| Frontend production build | Passed |
| Real MongoDB and Socket.IO suites | Not independently rerun; local MongoDB process could not start in the verification environment |

The checked source is the academic project, not a verified production deployment. No real credentials or personal records were used. The original recorded results above remain separate from these independent checks.
