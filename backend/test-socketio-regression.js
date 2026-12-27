/**
 * AlumniSphere Real Socket.IO Regression Suite (Local MongoDB v8.2.6)
 *
 * Uses socket.io-client from ../frontend/node_modules so zero extra backend dependencies are added.
 * Covers:
 *  - Real-time messaging & persistence
 *  - Unauthorized conversation markRead isolation
 *  - Reconnection after disconnect
 *  - Access token expiry (`tokenExpired` + disconnect)
 *  - Immediate revocation on logout-all (`forceLogout` + disconnect)
 *  - Immediate revocation on password reset
 *  - Suspended account handshake block
 *  - Deleted account disconnect & handshake block
 *  - R2 unconfigured 503 & unauthorized signed-URL 403
 */

const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
const path = require('path');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');

const { io: ioClient } = require(path.join(__dirname, '..', 'frontend', 'node_modules', 'socket.io-client'));

const DB_NAME = `alumnisphere_sio_reg_${Date.now()}`;
process.env.MONGO_URI = `mongodb://127.0.0.1:27017/${DB_NAME}`;
process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
process.env.NODE_ENV = 'development';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.AUTH_RATE_LIMIT_MAX = '50';
process.env.SECURITY_LOG_SILENT = 'true';
delete process.env.R2_ACCOUNT_ID;
delete process.env.R2_ACCESS_KEY_ID;
delete process.env.R2_SECRET_ACCESS_KEY;
delete process.env.R2_BUCKET_NAME;

const User = require('./models/User');
const Message = require('./models/Message');
const ActionToken = require('./models/ActionToken');
const RefreshToken = require('./models/RefreshToken');
const { createApp } = require('./server');
const { initSocket } = require('./socket');

const connectSocket = (baseUrl, token) =>
  new Promise((resolve, reject) => {
    const client = ioClient(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      timeout: 4000,
    });
    const timer = setTimeout(() => {
      client.disconnect();
      reject(new Error('Socket connect timeout'));
    }, 4500);
    client.once('connect', () => {
      clearTimeout(timer);
      resolve(client);
    });
    client.once('connect_error', (err) => {
      clearTimeout(timer);
      client.disconnect();
      reject(err);
    });
  });

const reqJson = async (baseUrl, urlPath, { method = 'POST', headers = {}, body } = {}) => {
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
  return { status: res.status, json, headers: res.headers };
};

(async () => {
  console.log(`\n🔌 Running Real Socket.IO Regression Tests (${DB_NAME})...\n`);
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all([User.init(), Message.init(), RefreshToken.init(), ActionToken.init()]);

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
    const pw = `SocketTest!${crypto.randomBytes(6).toString('hex')}`;
    const regA = await reqJson(baseUrl, '/api/auth/register', {
      body: { name: 'Socket A', email: 'socka@example.edu', password: pw, role: 'student' },
    });
    const regB = await reqJson(baseUrl, '/api/auth/register', {
      body: { name: 'Socket B', email: 'sockb@example.edu', password: pw, role: 'alumni' },
    });
    const regC = await reqJson(baseUrl, '/api/auth/register', {
      body: { name: 'Socket C', email: 'sockc@example.edu', password: pw, role: 'student' },
    });

    const userA = regA.json.user;
    const userB = regB.json.user;
    const userC = regC.json.user;
    let tokenA = regA.json.accessToken;
    const tokenB = regB.json.accessToken;
    const tokenC = regC.json.accessToken;

    let sockA;
    let sockB;
    let sockC;

    await run('Real-time messaging delivers to recipient and persists in MongoDB', async () => {
      sockA = await connectSocket(baseUrl, tokenA);
      sockB = await connectSocket(baseUrl, tokenB);

      const received = new Promise((resolve) => sockB.once('newMessage', resolve));
      sockA.emit('sendMessage', { receiver: userB._id, content: 'Hello from Socket A!' });
      const msg = await received;
      assert.strictEqual(msg.content, 'Hello from Socket A!');

      const count = await Message.countDocuments({ sender: userA._id, receiver: userB._id });
      assert.strictEqual(count, 1);
    });

    await run('Unauthorized third user cannot mark another conversation read', async () => {
      sockC = await connectSocket(baseUrl, tokenC);
      const convAB = [userA._id, userB._id].sort().join('_');
      sockC.emit('markRead', { conversationId: convAB });
      await new Promise((r) => setTimeout(r, 150));
      const msg = await Message.findOne({ conversationId: convAB });
      assert.strictEqual(msg.read, false);
      sockC.disconnect();
    });

    await run('Reconnection succeeds cleanly after client disconnect', async () => {
      sockB.disconnect();
      await new Promise((r) => setTimeout(r, 100));
      sockB = await connectSocket(baseUrl, tokenB);
      assert.strictEqual(sockB.connected, true);
    });

    await run('Short-lived access token expiry emits tokenExpired and disconnects socket', async () => {
      const shortToken = jwt.sign(
        { id: userA._id, ver: 0, typ: 'access' },
        process.env.JWT_SECRET,
        { expiresIn: '1s' }
      );
      const shortSock = await connectSocket(baseUrl, shortToken);
      const expiredEvent = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Expected tokenExpired')), 3000);
        shortSock.once('tokenExpired', (payload) => {
          clearTimeout(timer);
          resolve(payload);
        });
      });
      const payload = await expiredEvent;
      assert.strictEqual(payload.reason, 'access_token_expired');
      shortSock.disconnect();
    });

    await run('Logout-all emits forceLogout and disconnects active socket immediately', async () => {
      const forced = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Expected forceLogout')), 3000);
        sockA.once('forceLogout', (data) => {
          clearTimeout(timer);
          resolve(data);
        });
      });

      const out = await reqJson(baseUrl, '/api/auth/logout-all', {
        headers: { Authorization: `Bearer ${tokenA}`, 'X-Requested-With': 'AlumniSphere' },
        body: {},
      });
      assert.strictEqual(out.status, 200);
      const payload = await forced;
      assert.strictEqual(payload.reason, 'logout_all');

      // Reconnecting with old revoked token must fail
      await assert.rejects(() => connectSocket(baseUrl, tokenA));
    });

    await run('Password reset disconnects live socket and rejects old token', async () => {
      const loginA = await reqJson(baseUrl, '/api/auth/login', {
        body: { email: 'socka@example.edu', password: pw },
      });
      tokenA = loginA.json.accessToken;
      sockA = await connectSocket(baseUrl, tokenA);

      const forced = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Expected forceLogout on reset')), 3000);
        sockA.once('forceLogout', (data) => {
          clearTimeout(timer);
          resolve(data);
        });
      });

      const rawReset = crypto.randomBytes(32).toString('base64url');
      await ActionToken.create({
        user: userA._id,
        type: 'reset_password',
        tokenHash: crypto.createHash('sha256').update(rawReset).digest('hex'),
        expiresAt: new Date(Date.now() + 60_000),
      });

      const resetRes = await reqJson(baseUrl, '/api/auth/reset-password', {
        body: { token: rawReset, newPassword: `NewPw!${crypto.randomBytes(6).toString('hex')}` },
      });
      assert.strictEqual(resetRes.status, 200);
      const payload = await forced;
      assert.strictEqual(payload.reason, 'password_reset');
      await assert.rejects(() => connectSocket(baseUrl, tokenA));
    });

    await run('Suspended account cannot connect to Socket.IO', async () => {
      await User.updateOne({ _id: userB._id }, { $set: { suspended: true } });
      await assert.rejects(() => connectSocket(baseUrl, tokenB));
      await User.updateOne({ _id: userB._id }, { $set: { suspended: false } });
    });

    await run('Deleted account disconnects and cannot reconnect to Socket.IO', async () => {
      const admin = await User.create({
        name: 'Temp Admin',
        email: 'tmpadmin@example.edu',
        password: pw,
        role: 'admin',
      });
      const adminToken = jwt.sign(
        { id: admin._id, ver: 0, typ: 'access' },
        process.env.JWT_SECRET,
        { expiresIn: '15m' }
      );
      const delRes = await reqJson(baseUrl, `/api/users/admin/${userC._id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(delRes.status, 200);
      await assert.rejects(() => connectSocket(baseUrl, tokenC));
    });

    await run('R2 uploads fail safely (503) when unconfigured and block unauthorized signed URLs (403)', async () => {
      const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
      const upRes = await fetch(`${baseUrl}/api/uploads/avatar`, {
        method: 'POST',
        headers: {
          Connection: 'close',
          Authorization: `Bearer ${tokenB}`,
          'Content-Type': 'image/png',
        },
        body: fakePng,
      });
      assert.strictEqual(upRes.status, 503);

      const otherKey = `attachments/${userA._id}/0123456789abcdef0123456789abcdef.pdf`;
      const signedRes = await reqJson(baseUrl, `/api/uploads/signed-url?key=${encodeURIComponent(otherKey)}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.strictEqual(signedRes.status, 403);
    });

    sockB?.disconnect();
  } finally {
    await new Promise((resolve) => io.close(() => server.close(resolve)));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }

  console.log(`\n========================================`);
  console.log(`🔌 SOCKET.IO REGRESSION RESULTS: ${passed} / ${passed + failed} passed`);
  console.log(`========================================\n`);

  if (failed > 0) process.exit(1);
})();
