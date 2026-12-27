/**
 * AlumniSphere Production Auth & Hardening Test Suite
 *
 * Verifies:
 *  - Short-lived access token + HttpOnly rotating refresh cookie
 *  - Refresh token rotation & family reuse detection
 *  - CSRF & Origin verification on cookie-authenticated auth routes
 *  - Logout and Logout-All session invalidation (tokenVersion)
 *  - Per-account brute-force backoff lock
 *  - Optional Cloudflare Turnstile disabled by default and fail-closed when enabled
 *  - Optional R2 status stays disabled for inline attachments
 */

const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/alumnisphere_auth_test_mock';
process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
process.env.NODE_ENV = 'development';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.AUTH_RATE_LIMIT_MAX = '50';
process.env.SECURITY_LOG_SILENT = 'true';

const User = require('./models/User');
const RefreshToken = require('./models/RefreshToken');
const { verifyTurnstile } = require('./services/turnstile');
const { getR2Status } = require('./services/r2Storage');
const { createApp } = require('./server');

const USER_ID = '65e9f1a2b3c4d5e6f7a8b920';
let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    console.log(`  ✅ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(`     ${err.stack || err.message}`);
    failed++;
  }
}

function parseSetCookie(headers) {
  const list = headers.getSetCookie ? headers.getSetCookie() : [];
  const map = {};
  for (const raw of list) {
    const first = raw.split(';')[0];
    const eq = first.indexOf('=');
    if (eq > 0) {
      map[first.slice(0, eq).trim()] = {
        value: first.slice(eq + 1).trim(),
        raw,
      };
    }
  }
  return map;
}

async function reqJson(baseUrl, urlPath, { method = 'POST', headers = {}, body } = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      Connection: 'close',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, headers: res.headers, json, cookies: parseSetCookie(res.headers) };
}

(async () => {
  console.log('\n🔐 Running AlumniSphere Production Auth Hardening Tests...\n');

  const password = `AuthTest!${crypto.randomBytes(6).toString('hex')}`;
  const passwordHash = await bcrypt.hash(password, 4);

  const usersDb = new Map([
    [
      USER_ID,
      {
        _id: USER_ID,
        name: 'Auth Test User',
        email: 'authuser@example.edu',
        password: passwordHash,
        role: 'student',
        skills: [],
        connections: [],
        bookmarks: [],
        tokenVersion: 0,
        failedLoginAttempts: 0,
        lockUntil: null,
      },
    ],
  ]);

  const refreshTokensDb = new Map();

  const makeUserDoc = (raw) => ({
    ...raw,
    async comparePassword(candidate) {
      return bcrypt.compare(candidate, raw.password);
    },
    getProfileStrength() {
      return 60;
    },
    async save() {
      usersDb.set(String(raw._id), raw);
      return this;
    },
  });

  const makeQuery = (result) => {
    const q = {
      select() { return q; },
      populate() { return q; },
      then(resolve, reject) {
        return Promise.resolve(result).then(resolve, reject);
      },
    };
    return q;
  };

  User.findOne = (query) => {
    const found = Array.from(usersDb.values()).find((u) => u.email === query.email);
    return makeQuery(found ? makeUserDoc(found) : null);
  };
  User.findById = (id) => {
    const found = usersDb.get(String(id));
    return makeQuery(found ? makeUserDoc(found) : null);
  };
  User.updateOne = async (filter, update) => {
    const target = usersDb.get(String(filter._id));
    if (!target) return { modifiedCount: 0 };
    if (update.$set) Object.assign(target, update.$set);
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        target[k] = (target[k] || 0) + v;
      }
    }
    return { modifiedCount: 1 };
  };

  RefreshToken.create = async (doc) => {
    const id = crypto.randomBytes(12).toString('hex');
    const saved = { _id: id, revokedAt: null, ...doc };
    refreshTokensDb.set(saved.tokenHash, saved);
    return saved;
  };
  RefreshToken.findOne = async (query) => refreshTokensDb.get(query.tokenHash) || null;
  RefreshToken.findOneAndUpdate = async (filter, update) => {
    const rec = refreshTokensDb.get(filter.tokenHash);
    if (!rec) return null;
    if (filter.revokedAt === null && rec.revokedAt !== null) return null;
    if (filter.expiresAt?.$gt && rec.expiresAt <= filter.expiresAt.$gt) return null;
    const before = { ...rec };
    if (update.$set) Object.assign(rec, update.$set);
    return before;
  };
  RefreshToken.updateOne = async (filter, update) => {
    for (const rec of refreshTokensDb.values()) {
      if (String(rec._id) === String(filter._id)) {
        if (update.$set) Object.assign(rec, update.$set);
        return { modifiedCount: 1 };
      }
    }
    return { modifiedCount: 0 };
  };
  RefreshToken.updateMany = async (filter, update) => {
    let count = 0;
    for (const rec of refreshTokensDb.values()) {
      const matchFamily = !filter.familyId || rec.familyId === filter.familyId;
      const matchUser = !filter.user || String(rec.user) === String(filter.user);
      const matchRevoked = filter.revokedAt !== null || rec.revokedAt === null;
      if (matchFamily && matchUser && matchRevoked) {
        if (update.$set) Object.assign(rec, update.$set);
        count++;
      }
    }
    return { modifiedCount: count };
  };

  const { app } = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    let firstRefreshCookie = '';
    let secondRefreshCookie = '';
    let accessToken = '';

    await runTest('Login issues short-lived access JWT and HttpOnly refresh cookie', async () => {
      const res = await reqJson(baseUrl, '/api/auth/login', {
        body: { email: 'authuser@example.edu', password, rememberMe: true },
      });
      assert.strictEqual(res.status, 200);
      assert.ok(res.json.accessToken);
      const decoded = jwt.verify(res.json.accessToken, process.env.JWT_SECRET);
      assert.strictEqual(decoded.typ, 'access');
      assert.strictEqual(decoded.ver, 0);
      assert.ok(decoded.exp - decoded.iat <= 900, 'Access token TTL must be <= 15 minutes');

      const refreshCookie = res.cookies.as_refresh;
      assert.ok(refreshCookie, 'Expected as_refresh cookie');
      assert.match(refreshCookie.raw, /HttpOnly/i);
      assert.match(refreshCookie.raw, /Path=\/api\/auth/i);
      assert.match(refreshCookie.raw, /SameSite=Lax/i);
      firstRefreshCookie = refreshCookie.value;
      accessToken = res.json.accessToken;
    });

    await runTest('CSRF protection blocks refresh without custom header or from disallowed origin', async () => {
      const noHeader = await reqJson(baseUrl, '/api/auth/refresh', {
        headers: { Cookie: `as_refresh=${firstRefreshCookie}` },
        body: {},
      });
      assert.strictEqual(noHeader.status, 403);

      const badOrigin = await reqJson(baseUrl, '/api/auth/refresh', {
        headers: {
          Cookie: `as_refresh=${firstRefreshCookie}`,
          Origin: 'https://evil.example',
          'X-Requested-With': 'AlumniSphere',
        },
        body: {},
      });
      assert.strictEqual(badOrigin.status, 403);
    });

    await runTest('Refresh rotates token and reuse of old token revokes entire session family', async () => {
      const rotated = await reqJson(baseUrl, '/api/auth/refresh', {
        headers: {
          Cookie: `as_refresh=${firstRefreshCookie}`,
          'X-Requested-With': 'AlumniSphere',
        },
        body: {},
      });
      assert.strictEqual(rotated.status, 200);
      assert.ok(rotated.json.accessToken);
      secondRefreshCookie = rotated.cookies.as_refresh?.value;
      assert.ok(secondRefreshCookie && secondRefreshCookie !== firstRefreshCookie);

      // Reuse the OLD rotated refresh token INSIDE the 5s grace window -> 409 REFRESH_RACE (no false-positive kill!)
      const raceHit = await reqJson(baseUrl, '/api/auth/refresh', {
        headers: {
          Cookie: `as_refresh=${firstRefreshCookie}`,
          'X-Requested-With': 'AlumniSphere',
        },
        body: {},
      });
      assert.strictEqual(raceHit.status, 409);
      assert.strictEqual(raceHit.json.code, 'REFRESH_RACE');

      // Age the old rotated token past the 5s grace window -> MUST trigger family revocation!
      for (const rec of refreshTokensDb.values()) {
        if (rec.revokedReason === 'rotated') {
          rec.revokedAt = new Date(Date.now() - 10_000);
        }
      }

      const reuse = await reqJson(baseUrl, '/api/auth/refresh', {
        headers: {
          Cookie: `as_refresh=${firstRefreshCookie}`,
          'X-Requested-With': 'AlumniSphere',
        },
        body: {},
      });
      assert.strictEqual(reuse.status, 401);

      // Even the newer token in that same family must now be revoked!
      const afterReuse = await reqJson(baseUrl, '/api/auth/refresh', {
        headers: {
          Cookie: `as_refresh=${secondRefreshCookie}`,
          'X-Requested-With': 'AlumniSphere',
        },
        body: {},
      });
      assert.strictEqual(afterReuse.status, 401);
    });

    await runTest('Logout revokes refresh cookie and Logout-All invalidates existing access tokens', async () => {
      const loginRes = await reqJson(baseUrl, '/api/auth/login', {
        body: { email: 'authuser@example.edu', password },
      });
      assert.strictEqual(loginRes.status, 200);
      const liveToken = loginRes.json.accessToken;
      const liveCookie = loginRes.cookies.as_refresh.value;

      const meOk = await reqJson(baseUrl, '/api/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${liveToken}` },
      });
      assert.strictEqual(meOk.status, 200);

      // Logout-All bumps tokenVersion and revokes all refresh cookies
      const logoutAllRes = await reqJson(baseUrl, '/api/auth/logout-all', {
        headers: {
          Authorization: `Bearer ${liveToken}`,
          Cookie: `as_refresh=${liveCookie}`,
          'X-Requested-With': 'AlumniSphere',
        },
        body: {},
      });
      assert.strictEqual(logoutAllRes.status, 200);

      // Old access token MUST immediately fail with 401
      const meRevoked = await reqJson(baseUrl, '/api/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${liveToken}` },
      });
      assert.strictEqual(meRevoked.status, 401);

      // Old refresh cookie MUST also fail
      const refreshRevoked = await reqJson(baseUrl, '/api/auth/refresh', {
        headers: {
          Cookie: `as_refresh=${liveCookie}`,
          'X-Requested-With': 'AlumniSphere',
        },
        body: {},
      });
      assert.strictEqual(refreshRevoked.status, 401);
    });

    await runTest('Per-account brute-force backoff locks account after 10 consecutive failures', async () => {
      // Reset counter
      usersDb.get(USER_ID).failedLoginAttempts = 0;
      usersDb.get(USER_ID).lockUntil = null;

      for (let i = 0; i < 10; i++) {
        const fail = await reqJson(baseUrl, '/api/auth/login', {
          body: { email: 'authuser@example.edu', password: 'wrong-password' },
        });
        assert.strictEqual(fail.status, 401);
      }

      const locked = await reqJson(baseUrl, '/api/auth/login', {
        body: { email: 'authuser@example.edu', password },
      });
      assert.strictEqual(locked.status, 429);
    });

    await runTest('Optional Turnstile fails closed when enabled and R2 keeps attachments disabled', async () => {
      // Turnstile disabled by default
      delete process.env.TURNSTILE_SECRET_KEY;
      let calledNext = false;
      await verifyTurnstile({ body: {}, headers: {} }, {}, () => { calledNext = true; });
      assert.strictEqual(calledNext, true);

      // Turnstile enabled without token -> 403 fail closed
      process.env.TURNSTILE_SECRET_KEY = 'dummy-test-secret';
      let statusSent = null;
      await verifyTurnstile(
        { body: {}, headers: {}, socket: { remoteAddress: '127.0.0.1' } },
        { status(code) { statusSent = code; return { json() {} }; } },
        () => { throw new Error('Should not call next without token'); }
      );
      assert.strictEqual(statusSent, 403);
      delete process.env.TURNSTILE_SECRET_KEY;

      // R2 stays inactive when credentials are unset + validates magic bytes & blocks SVG/HTML/path traversal
      const r2 = getR2Status();
      assert.strictEqual(r2.configured, false);
      assert.strictEqual(r2.attachmentsEnabled, false);
      assert.strictEqual(r2.malwareScanning, false);

      const { validateBinaryUpload, isSafeObjectKey } = require('./services/r2Storage');
      const fakePng = Buffer.from('<svg onload=alert(1)></svg>');
      assert.strictEqual(validateBinaryUpload({ buffer: fakePng, mimeType: 'image/png', purpose: 'avatar' }).ok, false);
      assert.strictEqual(validateBinaryUpload({ buffer: fakePng, mimeType: 'image/svg+xml', purpose: 'attachment' }).ok, false);
      assert.strictEqual(validateBinaryUpload({ buffer: Buffer.from('<html>'), mimeType: 'text/html', purpose: 'attachment' }).ok, false);
      const realPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
      assert.strictEqual(validateBinaryUpload({ buffer: realPng, mimeType: 'image/png', purpose: 'avatar' }).ok, true);
      assert.strictEqual(isSafeObjectKey('avatars/../etc/passwd'), false);
      assert.strictEqual(isSafeObjectKey('avatars/65e9f1a2b3c4d5e6f7a8b920/0123456789abcdef0123456789abcdef.png'), true);

      // Sentry event scrubbing strips headers, cookies, data, and email
      const { scrubEvent } = require('./services/sentry');
      const scrubbed = scrubEvent({
        request: {
          headers: { Authorization: 'Bearer secret', Cookie: 'as_refresh=abc', 'User-Agent': 'Test' },
          cookies: { as_refresh: 'abc' },
          data: { password: 'secret' },
        },
        user: { id: USER_ID, email: 'private@example.edu', ip_address: '1.2.3.4' },
      });
      assert.strictEqual(scrubbed.request.headers.Authorization, '[REDACTED]');
      assert.strictEqual(scrubbed.request.headers.Cookie, '[REDACTED]');
      assert.strictEqual(scrubbed.request.headers['User-Agent'], 'Test');
      assert.strictEqual(scrubbed.request.cookies, undefined);
      assert.strictEqual(scrubbed.request.data, undefined);
      assert.strictEqual(scrubbed.user.email, undefined);
      assert.strictEqual(scrubbed.user.ip_address, undefined);
    });

    // Keep reference check clean
    assert.ok(accessToken);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(`\n========================================`);
  console.log(`🔐 AUTH HARDENING RESULTS: ${passed} / ${passed + failed} passed`);
  console.log(`========================================\n`);

  if (failed > 0) process.exit(1);
})();
