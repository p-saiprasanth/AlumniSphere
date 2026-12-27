# Security Controls & Limitations

AlumniSphere follows OWASP ASVS 5.0 practices across authentication, session management, authorization, validation, headers, and logging.

## Implemented Controls

- **Startup Environment Validation (`backend/config/env.js`):** Fails fast if `MONGO_URI` or `JWT_SECRET` is missing, if `JWT_SECRET` is shorter than 32 characters or matches known placeholders, or if production `CORS_ORIGIN` contains wildcards, `localhost`, or non-HTTPS origins.
- **Password & Session Security:** `bcryptjs` (12 salt rounds), 15m in-memory access JWTs (`typ: 'access'`, `ver: tokenVersion`), SHA-256 hashed rotating `HttpOnly` refresh cookies (`as_refresh`), atomic rotation with 5s multi-tab grace window (`409 REFRESH_RACE`), family-wide reuse detection, and immediate Socket.IO revocation.
- **CSRF & CORS:** `backend/middleware/csrf.js` validates `Origin`/`Referer` against the CORS allowlist plus `X-Requested-With: AlumniSphere` or double-submit `X-CSRF-Token` on cookie-authenticated auth routes. REST API and Socket.IO share `backend/config/cors.js`.
- **Authorization & Privacy:** Strict `403` on public `role: "admin"` registration; last-admin demotion protection; ownership-scoped notification updates (`404` on cross-user access); positive user field projections (`backend/utils/projections.js`); caller-scoped relationship statuses; conversation-participant checks on private R2 signed URLs and `markRead`.
- **Abuse & Injection Defenses:** `helmet` security headers, matching headers in `vercel.json` and `frontend/vercel.json`, `express-rate-limit` on `/api/*` with stricter auth/recovery/upload limiters, per-account 10-failure temporary login lock (`15m`), `100kb` JSON body limit, NoSQL operator/prototype-pollution key rejection, regex escaping, and strict pagination caps.
- **Structured Logging & Monitoring:** `backend/utils/securityLogger.js` emits single-line JSON events correlated by `X-Request-Id` with redaction of passwords, tokens, cookies, auth headers, emails, and message bodies. Optional `@sentry/node` and `@sentry/react` scrub headers, cookies, URL query strings, breadcrumbs, and PII (`sendDefaultPii: false`, replay disabled).
- **Safe Uploads:** Inline Base64/data-URL chat attachments are rejected (`400`). Private R2 uploads enforce magic-byte verification (JPEG, PNG, WebP, PDF only), randomized keys, path-traversal checks, owner/admin/participant authorization, and `Content-Disposition: attachment`.
- **Guarded Seed Scripts:** `backend/seed.js` and `backend/seed-demo.js` refuse to run when `NODE_ENV=production` and require explicit `ALLOW_DEMO_SEED=true`, `--confirm-dev-seed`, and `DEMO_USER_PASSWORD`.

## WebShield Source Assessment Summary

41 Java source/config files from the external WebShield project were reviewed offline (no Java runtime or gateway was added):
- **Rejected (not suitable):** `SqlInjectionDetector` and `XssDetector` (raw uppercase substring checks cause severe false positives on legitimate developer/alumni content and are easily bypassed via encoding/comments).
- **Adapted with changes:** Immutable admin audit trail (`AdminAuditLog.js`) and request-ID-correlated structured threat logging without logging normal clean requests.
- **Avoided pitfalls:** Production uses `app.set('trust proxy', 1)` (avoiding WebShield's raw `remoteAddress` proxy-IP collapse) and combines IP rate limits with per-account backoff (avoiding campus-NAT IP lockouts).

## Known Limitations

- **No malware/AV scanning on R2 uploads:** `malwareScanning` is `false`. Uploads rely on magic-byte checks, private storage, and attachment disposition.
- **External services require live credentials:** Resend, Turnstile, R2, Sentry, and MongoDB Atlas are inactive/unverified against live accounts until configured in hosting dashboards.
- **Cross-origin third-party cookies:** `vercel.app` ↔ `onrender.com` requires `COOKIE_SAMESITE=none` + HTTPS; Safari ITP may restrict cross-site cookies unless a shared parent domain is used (see [DEPLOYMENT.md](DEPLOYMENT.md)).
