# AlumniSphere

A full-stack alumni networking and mentorship platform connecting students and alumni through profiles, professional connections, mentorship, career opportunities and real-time messaging.

## Features

- Student and alumni accounts, profiles and searchable directory.
- Connection requests and mentorship workflows.
- Real-time chat, typing indicators, presence and message history.
- Career opportunities, bookmarks and notifications.
- Role-protected admin management and audit logging.
- Session security with short-lived JWTs, rotating refresh tokens, CSRF protection and rate limits.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, Vite 8, Tailwind CSS, React Router |
| Backend | Node.js, Express, Socket.IO |
| Database | MongoDB, Mongoose |
| Optional services | Resend, Cloudflare Turnstile, Cloudflare R2, Sentry |

## Getting Started

Requires Node.js >=20.19.0 (compatible with Vite 8) and a dedicated local MongoDB database.

### Backend

```bash
cd backend
npm ci
```

Copy `.env.example` to `.env`. Set `MONGO_URI`, a random 32+ character `JWT_SECRET` and `CORS_ORIGIN=http://localhost:5173`. Start with `npm start`.

### Frontend

In another terminal from the repository root:

```bash
cd frontend
npm ci
```

Copy `.env.example` to `.env`, set `VITE_API_URL=http://localhost:5000/api` and `VITE_SOCKET_URL=http://localhost:5000`, then run `npm run dev`.

Open http://localhost:5173. Use a dedicated local database and synthetic test accounts.

## Testing

```bash
cd backend
npm test
node test-real-mongo-auth.js
node test-socketio-regression.js
```

From `frontend/`, run `npm run lint` and `npm run build`.

The project's [testing guide](docs/TESTING.md) records 41/41 backend checks and a successful frontend lint/build on 27 December 2026. These reported results have not yet been independently rerun for this GitHub upload. Live external services and deployed HTTPS/WSS flows require separate verification.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API Reference](docs/API_REFERENCE.md)
- [Security controls and limitations](docs/SECURITY.md)
- [Deployment guide](docs/DEPLOYMENT.md)
- [Testing guide](docs/TESTING.md)
