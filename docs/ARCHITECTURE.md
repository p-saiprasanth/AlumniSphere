# Architecture Overview

AlumniSphere is a decoupled MERN full-stack application connecting students and alumni for networking, mentorship, career opportunities, and real-time messaging.

## High-Level Flow

```text
React 19 + Vite 8 Frontend (Vercel)
  ├── REST requests (Axios, in-memory JWT, CSRF header, credentials)
  └── WebSocket (Socket.IO Client 4, JWT handshake)
        │
        ▼
Node.js 20+ / Express 4 API + Socket.IO 4 Server (Render)
  ├── Security middleware: Helmet, CORS, Request ID, Rate Limits, NoSQL Operator Guard
  ├── Auth: 15m JWT access token + HttpOnly rotating refresh cookie + tokenVersion
  ├── Optional services: Resend (email), Turnstile (captcha), R2 (storage), Sentry (errors)
  └── Mongoose 9 ODM (MongoDB Driver 7)
        │
        ▼
MongoDB / MongoDB Atlas
```

## Technology Stack

| Layer | Technologies |
|-------|-------------|
| **Frontend** | React 19, Vite 8, Tailwind CSS 3, React Router 7, Axios, Socket.IO Client 4, Framer Motion, Lucide React, React Hot Toast, `@sentry/react` (optional) |
| **Backend** | Node.js `>=20.19.0`, Express 4, Socket.IO 4, Mongoose 9.13.6, MongoDB Driver 7.9.1, JWT, `bcryptjs` (12 rounds), Helmet 9, `express-rate-limit` 8 |
| **Optional Services** | Resend (`resend`), Cloudflare Turnstile (Siteverify), Cloudflare R2 (`@aws-sdk/client-s3` + presigner), Sentry (`@sentry/node`) |

## Core Database Models (`backend/models/`)

- **`User`**: Profile fields, `role` (`student` | `alumni` | `admin`), `connections`, `bookmarks`, `tokenVersion`, `failedLoginAttempts`, `lockUntil`, `emailVerified`, `emailVerifiedAt`, `lastVerificationEmailSentAt`, `suspended`.
- **`RefreshToken`**: SHA-256 `tokenHash`, `familyId`, `expiresAt` (TTL index), `revokedAt`, `revokedReason`, `replacedByTokenHash`, `rememberMe`, `userAgent`, `ip`.
- **`ActionToken`**: SHA-256 hashed single-use tokens for `verify_email` (`24h`) and `reset_password` (`15m`), with `expiresAt` TTL index.
- **`AdminAuditLog`**: Append-only log for admin mutations (`USER_ROLE_CHANGED`, `USER_DELETED`, etc.) linked by `requestId`.
- **`ConnectionRequest`**, **`MentorshipRequest`**, **`Message`**, **`Opportunity`**, **`Notification`**: Domain collections with compound/conversation indexes.

## Authentication Lifecycle

1. **Login / Register** returns a **15-minute access JWT** (`{ id, ver, typ: 'access' }`) held **in memory only** on the frontend (`frontend/src/services/api.js`), and sets an **HttpOnly, Secure, SameSite** refresh cookie (`as_refresh`, scoped to `Path=/api/auth`) plus a CSRF cookie (`as_csrf`).
2. **Refresh (`POST /api/auth/refresh`)** atomically claims the active token (`RefreshToken.findOneAndUpdate`), issues a new cookie + access JWT in the same `familyId`, and enforces a `5s` grace window (`409 REFRESH_RACE`) for simultaneous multi-tab refreshes. Reuse outside the grace window revokes the entire `familyId` and disconnects active sockets.
3. **Revocation (`logout-all`, password change, password reset, deletion)** increments `user.tokenVersion`, revokes refresh tokens, and calls `disconnectUserSockets()`.
4. **Socket.IO** validates the access JWT, `typ === 'access'`, `tokenVersion`, and `suspended === false` on handshake, and sets an expiry timer (`tokenExpired` event + disconnect).

## Frontend Structure (`frontend/src/`)

- **Stitch Design System:** Warm ivory (`#F7F5F0`), soft beige (`#EAE3D8`), white cards (`#FFFFFF`), charcoal ink (`#292B28`), sage (`#51604F`), terracotta accent (`#B86B52`); `Manrope` + `Inter` + `Source Code Pro`.
- **Context Separation:** Shared context objects and hooks live in `src/context/contexts.js`; provider files (`AuthContext.jsx`, `NotificationContext.jsx`, `SocketContext.jsx`, `ThemeContext.jsx`) export only React components.
- **Route Code Splitting:** All authenticated and recovery pages use `React.lazy` + `Suspense` in `src/App.jsx`.
