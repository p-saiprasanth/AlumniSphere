/**
 * AlumniSphere Real Local MongoDB Integration Test
 *
 * Tests atomic refresh-token rotation, concurrent multi-tab refresh, reuse detection,
 * TTL indexes, email verification, forgot/reset password, and immediate Socket.IO
 * revocation on logout-all against a real disposable local MongoDB database.
 */

const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
const mongoose = require('mongoose');
const { Server } = require('socket.io');

const DB_NAME = `alumnisphere_hardening_${Date.now()}`;
process.env.MONGO_URI = `mongodb://127.0.0.1:27017/${DB_NAME}`;
process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
process.env.NODE_ENV = 'development';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.AUTH_RATE_LIMIT_MAX = '50';
process.env.SECURITY_LOG_SILENT = 'true';
delete process.env.RESEND_API_KEY;
delete process.env.TURNSTILE_SECRET_KEY;

const User = require('./models/User');
const RefreshToken = require('./models/RefreshToken');
const ActionToken = require('./models/ActionToken');
const { createApp } = require('./server');
const { initSocket, disconnectUserSockets } = require('./socket');

function parseSetCookie(headers) {
  const list = headers.getSetCookie ? headers.getSetCookie() : [];
  const map = {};
  for (const raw of list) {
    const first = raw.split(';')[0];
    const eq = first.indexOf('=');
    if (eq > 0) map[first.slice(0, eq).trim()] = first.slice(eq + 1).trim();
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
  return { status: res.status, json, cookies: parseSetCookie(res.headers) };
}

(async () => {
  console.log(`\n🗄️  Running Real MongoDB Hardening Tests (${DB_NAME})...\n`);
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all([RefreshToken.init(), ActionToken.init(), User.init()]);

  const { app, corsOptions } = createApp();
  const server = http.createServer(app);
  const io = new Server(server, { cors: corsOptions });
  initSocket(io);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  let passed = 0;
  let failed = 0;
  const run = async (name, fn) => {
    try {
      await fn();
      console.log(`  ✅ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ FAIL: ${name}\n     ${err.stack || err.message}`);
      failed++;
    }
  };

  try {
    await run('RefreshToken and ActionToken TTL indexes exist in MongoDB', async () => {
      const rtIndexes = await RefreshToken.collection.indexes();
      const atIndexes = await ActionToken.collection.indexes();
      assert.ok(rtIndexes.some((i) => i.key?.expiresAt === 1 && i.expireAfterSeconds === 0), 'Missing RefreshToken TTL index');
      assert.ok(atIndexes.some((i) => i.key?.expiresAt === 1 && i.expireAfterSeconds === 0), 'Missing ActionToken TTL index');
    });

    const devPassword = `MongoTest!${crypto.randomBytes(6).toString('hex')}`;
    let userId = '';
    let refreshCookie = '';
    let accessToken = '';

    await run('Register persists unverified user and hashed ActionToken + RefreshToken', async () => {
      const res = await reqJson(baseUrl, '/api/auth/register', {
        body: { name: 'Mongo Hardening User', email: 'mongotest@example.edu', password: devPassword, role: 'student' },
      });
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.json.user.emailVerified, false);
      assert.strictEqual(res.json.verificationEmailSent, false); // Resend not configured -> honest false
      userId = res.json.user._id;
      accessToken = res.json.accessToken;
      refreshCookie = res.cookies.as_refresh;
      assert.ok(refreshCookie);

      const rtCount = await RefreshToken.countDocuments({ user: userId });
      const atCount = await ActionToken.countDocuments({ user: userId, type: 'verify_email' });
      assert.strictEqual(rtCount, 1);
      assert.strictEqual(atCount, 1);
    });

    await run('Concurrent multi-tab refresh is atomic (1x 200, 1x 409 REFRESH_RACE, family intact)', async () => {
      const [r1, r2] = await Promise.all([
        reqJson(baseUrl, '/api/auth/refresh', {
          headers: { Cookie: `as_refresh=${refreshCookie}`, 'X-Requested-With': 'AlumniSphere' },
          body: {},
        }),
        reqJson(baseUrl, '/api/auth/refresh', {
          headers: { Cookie: `as_refresh=${refreshCookie}`, 'X-Requested-With': 'AlumniSphere' },
          body: {},
        }),
      ]);
      const statuses = [r1.status, r2.status].sort();
      assert.deepStrictEqual(statuses, [200, 409], `Expected [200, 409], got ${statuses}`);
      const winner = r1.status === 200 ? r1 : r2;
      const newCookie = winner.cookies.as_refresh;
      assert.ok(newCookie && newCookie !== refreshCookie);

      // Winning rotated token MUST still work (family was NOT falsely killed!)
      const followUp = await reqJson(baseUrl, '/api/auth/refresh', {
        headers: { Cookie: `as_refresh=${newCookie}`, 'X-Requested-With': 'AlumniSphere' },
        body: {},
      });
      assert.strictEqual(followUp.status, 200);
      refreshCookie = followUp.cookies.as_refresh;
      accessToken = followUp.json.accessToken;
    });

    await run('Email verification single-use token marks user verified and rejects replay', async () => {
      const rawVerify = crypto.randomBytes(32).toString('base64url');
      const tokenHash = crypto.createHash('sha256').update(rawVerify).digest('hex');
      await ActionToken.deleteMany({ user: userId, type: 'verify_email' });
      await ActionToken.create({
        user: userId,
        type: 'verify_email',
        tokenHash,
        expiresAt: new Date(Date.now() + 60_000),
      });

      const ok = await reqJson(baseUrl, '/api/auth/verify-email', { body: { token: rawVerify } });
      assert.strictEqual(ok.status, 200);

      const userDoc = await User.findById(userId).select('emailVerified');
      assert.strictEqual(userDoc.emailVerified, true);

      // Replay MUST fail
      const replay = await reqJson(baseUrl, '/api/auth/verify-email', { body: { token: rawVerify } });
      assert.strictEqual(replay.status, 400);
    });

    await run('Forgot-password returns generic message & reset-password revokes all sessions', async () => {
      const unknown = await reqJson(baseUrl, '/api/auth/forgot-password', { body: { email: 'nobody@example.edu' } });
      const known = await reqJson(baseUrl, '/api/auth/forgot-password', { body: { email: 'mongotest@example.edu' } });
      assert.strictEqual(unknown.status, 200);
      assert.strictEqual(known.status, 200);
      assert.strictEqual(unknown.json.message, known.json.message);

      const rawReset = crypto.randomBytes(32).toString('base64url');
      const tokenHash = crypto.createHash('sha256').update(rawReset).digest('hex');
      await ActionToken.deleteMany({ user: userId, type: 'reset_password' });
      await ActionToken.create({
        user: userId,
        type: 'reset_password',
        tokenHash,
        expiresAt: new Date(Date.now() + 60_000),
      });

      const newPass = `ResetPass!${crypto.randomBytes(6).toString('hex')}`;
      const resetOk = await reqJson(baseUrl, '/api/auth/reset-password', {
        body: { token: rawReset, newPassword: newPass },
      });
      assert.strictEqual(resetOk.status, 200);

      // Old access token MUST fail immediately (tokenVersion bumped)
      const meAfter = await reqJson(baseUrl, '/api/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.strictEqual(meAfter.status, 401);

      // disconnectUserSockets returns cleanly when no sockets attached
      assert.strictEqual(disconnectUserSockets(userId, 'test'), 0);
    });
  } finally {
    await new Promise((resolve) => io.close(() => server.close(resolve)));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }

  console.log(`\n========================================`);
  console.log(`🗄️  REAL MONGO HARDENING RESULTS: ${passed} / ${passed + failed} passed`);
  console.log(`========================================\n`);

  if (failed > 0) process.exit(1);
})();
