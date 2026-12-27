/**
 * AlumniSphere Security Regression Test Suite
 *
 * Exercises the REAL Express application, middleware, CORS config, env validation,
 * Helmet headers, rate limiting, controllers, attachment validator, projections,
 * and demo seeding guards without requiring a live MongoDB instance.
 */

const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
const { spawnSync } = require('child_process');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Generate ephemeral test secret (never hardcoded)
const TEST_SECRET = crypto.randomBytes(48).toString('hex');
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/alumnisphere_test_mock';
process.env.JWT_SECRET = TEST_SECRET;
process.env.NODE_ENV = 'development';
process.env.CORS_ORIGIN = 'https://alumni-sphere-six.vercel.app';
process.env.AUTH_RATE_LIMIT_MAX = '5';
process.env.API_RATE_LIMIT_MAX = '100';

const { validateEnv } = require('./config/env');
const { isOriginAllowed } = require('./config/cors');
const { escapeRegex, hasMongoOperator, isValidObjectId } = require('./utils/validation');
const { validateAttachment, MAX_ATTACHMENT_BYTES } = require('./utils/attachmentValidator');
const User = require('./models/User');
const RefreshToken = require('./models/RefreshToken');
const Notification = require('./models/Notification');
const { logSecurityEvent } = require('./utils/securityLogger');
const Message = require('./models/Message');
const MentorshipRequest = require('./models/MentorshipRequest');
const ConnectionRequest = require('./models/ConnectionRequest');
const Opportunity = require('./models/Opportunity');
const { createApp } = require('./server');

const STUDENT_ID = '65e9f1a2b3c4d5e6f7a8b901';
const ALUMNI_ID = '65e9f1a2b3c4d5e6f7a8b902';
const ADMIN_ID = '65e9f1a2b3c4d5e6f7a8b903';
const NOTIF_OWN_ID = '65e9f1a2b3c4d5e6f7a8b910';
const NOTIF_OTHER_ID = '65e9f1a2b3c4d5e6f7a8b911';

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

function makeQuery(result) {
  const q = {
    selected: null,
    populated: [],
    select(fields) {
      q.selected = fields;
      return q;
    },
    populate(field, sel) {
      q.populated.push({ field, sel });
      return q;
    },
    sort() { return q; },
    skip() { return q; },
    limit() { return q; },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
  return q;
}

function projectDoc(doc, selectStr) {
  if (!selectStr || typeof selectStr !== 'string') return { ...doc };
  const tokens = selectStr.trim().split(/\s+/);
  if (tokens.some((t) => t.startsWith('-'))) {
    const out = { ...doc };
    for (const t of tokens) {
      if (t.startsWith('-')) delete out[t.slice(1)];
    }
    return out;
  }
  const out = { _id: doc._id };
  for (const t of tokens) {
    if (Object.prototype.hasOwnProperty.call(doc, t)) out[t] = doc[t];
  }
  return out;
}

function makeUserDoc(raw, selected) {
  const projected = projectDoc(raw, selected);
  return {
    ...projected,
    async comparePassword(candidate) {
      return bcrypt.compare(candidate, raw.password);
    },
    getProfileStrength() {
      return 80;
    },
    toJSON() {
      return { ...projected, profileStrength: 80 };
    },
    async populate() {
      return this;
    },
  };
}

async function request(baseUrl, urlPath, { method = 'GET', headers = {}, body } = {}) {
  let res;
  try {
    res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers: {
        Connection: 'close',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
    });
  } catch (err) {
    throw new Error(`fetch failed for ${method} ${urlPath}: ${err.cause ? err.cause.message || err.cause.code : err.message}`);
  }
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
}

(async () => {
  console.log('\n🔒 Running AlumniSphere Security Regression Tests...\n');

  // Seed in-memory users (hashes generated dynamically)
  const testPassword = crypto.randomBytes(12).toString('base64url');
  const passwordHash = await bcrypt.hash(testPassword, 4);
  const usersDb = new Map([
    [
      STUDENT_ID,
      {
        _id: STUDENT_ID,
        name: 'Test Student',
        email: 'student@example.edu',
        password: passwordHash,
        role: 'student',
        avatar: '',
        headline: 'CS Student',
        bio: 'Learning',
        skills: ['React', 'Node.js'],
        industry: 'Technology',
        course: 'B.Tech CSE',
        experience: 0,
        location: 'Campus',
        company: '',
        graduationYear: 2027,
        connections: [ALUMNI_ID],
        bookmarks: ['65e9f1a2b3c4d5e6f7a8b999'],
        profileViews: 5,
      },
    ],
    [
      ALUMNI_ID,
      {
        _id: ALUMNI_ID,
        name: 'Test Alumni',
        email: 'alumni@private-domain.example',
        password: passwordHash,
        role: 'alumni',
        avatar: '',
        headline: 'Senior Engineer',
        bio: 'Mentoring',
        skills: ['React', 'System Design'],
        industry: 'Technology',
        course: 'B.Tech CSE',
        experience: 6,
        location: 'Remote',
        company: 'ExampleCorp',
        graduationYear: 2019,
        connections: [STUDENT_ID, ADMIN_ID],
        bookmarks: ['65e9f1a2b3c4d5e6f7a8b888'],
        profileViews: 40,
      },
    ],
    [
      ADMIN_ID,
      {
        _id: ADMIN_ID,
        name: 'Test Admin',
        email: 'admin@internal.example',
        password: passwordHash,
        role: 'admin',
        avatar: '',
        headline: 'Admin',
        bio: '',
        skills: [],
        industry: 'Technology',
        course: '',
        experience: 10,
        location: 'HQ',
        company: 'AlumniSphere',
        graduationYear: 2015,
        connections: [ALUMNI_ID],
        bookmarks: [],
        profileViews: 10,
      },
    ],
  ]);

  const notifsDb = new Map([
    [NOTIF_OWN_ID, { _id: NOTIF_OWN_ID, user: STUDENT_ID, read: false, title: 'Own' }],
    [NOTIF_OTHER_ID, { _id: NOTIF_OTHER_ID, user: ALUMNI_ID, read: false, title: 'Other' }],
  ]);

  const capturedUserSelects = [];

  // Stub Mongoose model methods strictly for isolated HTTP security testing
  User.findOne = (query) => {
    const found = Array.from(usersDb.values()).find((u) => u.email === query.email);
    return makeQuery(found ? makeUserDoc(found, null) : null);
  };
  User.findById = (id) => {
    const found = usersDb.get(String(id));
    const q = makeQuery(null);
    q.then = (resolve, reject) => {
      if (q.selected) capturedUserSelects.push(q.selected);
      const doc = found ? makeUserDoc(found, q.selected) : null;
      return Promise.resolve(doc).then(resolve, reject);
    };
    return q;
  };
  User.find = (query) => {
    const q = makeQuery(null);
    q.then = (resolve, reject) => {
      if (q.selected) capturedUserSelects.push(q.selected);
      const list = Array.from(usersDb.values())
        .filter((u) => {
          if (query._id && query._id.$ne && u._id === String(query._id.$ne)) return false;
          if (query.role && u.role !== query.role) return false;
          return true;
        })
        .map((u) => makeUserDoc(u, q.selected));
      return Promise.resolve(list).then(resolve, reject);
    };
    return q;
  };
  User.countDocuments = async (query = {}) => {
    return Array.from(usersDb.values()).filter((u) => {
      if (query.role && u.role !== query.role) return false;
      return true;
    }).length;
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

  // In-memory RefreshToken stub for auth endpoints inside security regression suite
  const refreshTokensDb = new Map();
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
  User.create = async (data) => {
    const newId = '65e9f1a2b3c4d5e6f7a8b9ff';
    const raw = { _id: newId, ...data, connections: [], bookmarks: [], profileViews: 0 };
    usersDb.set(newId, raw);
    return makeUserDoc(raw, '-password');
  };
  User.findByIdAndUpdate = (id, update) => {
    const existing = usersDb.get(String(id));
    if (!existing) return makeQuery(null);
    const updated = { ...existing, ...update };
    usersDb.set(String(id), updated);
    const q = makeQuery(null);
    q.then = (resolve) => Promise.resolve(makeUserDoc(updated, q.selected)).then(resolve);
    return q;
  };
  User.aggregate = async (pipeline) => {
    const projectStage = pipeline.find((s) => s.$project)?.$project || {};
    return Array.from(usersDb.values())
      .filter((u) => u.role === 'alumni')
      .map((u) => {
        const out = {};
        for (const [k, v] of Object.entries(projectStage)) {
          if (v === 1 && Object.prototype.hasOwnProperty.call(u, k)) out[k] = u[k];
        }
        return out;
      });
  };

  Notification.findOneAndUpdate = async (filter, update) => {
    const n = notifsDb.get(String(filter._id));
    if (!n || String(n.user) !== String(filter.user)) return null;
    n.read = update.$set?.read ?? true;
    return n;
  };

  MentorshipRequest.findOne = () => makeQuery(null);
  MentorshipRequest.find = () => makeQuery([]);
  ConnectionRequest.findOne = () => makeQuery(null);
  ConnectionRequest.find = () => makeQuery([]);

  Message.create = async (data) => ({
    _id: '65e9f1a2b3c4d5e6f7a8b9aa',
    ...data,
    createdAt: new Date().toISOString(),
    async populate() {
      return {
        ...this,
        sender: { _id: data.sender, name: 'Test Student', avatar: '', role: 'student' },
        receiver: { _id: data.receiver, name: 'Test Alumni', avatar: '', role: 'alumni' },
      };
    },
  });

  Opportunity.countDocuments = async () => 0;
  Opportunity.find = () => makeQuery([]);

  // Start real HTTP server
  const { app } = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const studentToken = jwt.sign({ id: STUDENT_ID }, TEST_SECRET, { expiresIn: '1h' });
  const alumniToken = jwt.sign({ id: ALUMNI_ID }, TEST_SECRET, { expiresIn: '1h' });
  const adminToken = jwt.sign({ id: ADMIN_ID }, TEST_SECRET, { expiresIn: '1h' });
  const wrongSecretToken = jwt.sign({ id: STUDENT_ID }, crypto.randomBytes(48).toString('hex'), { expiresIn: '1h' });
  const expiredToken = jwt.sign({ id: STUDENT_ID }, TEST_SECRET, { expiresIn: '-10s' });
  const nonObjectIdToken = jwt.sign({ id: 'not-an-object-id' }, TEST_SECRET, { expiresIn: '1h' });

  try {
    // 1. Environment validation
    await runTest('Env validation rejects missing/weak/placeholder secrets & insecure prod CORS', async () => {
      const saved = { ...process.env };
      try {
        process.env.NODE_ENV = 'production';
        delete process.env.MONGO_URI;
        delete process.env.JWT_SECRET;
        delete process.env.CORS_ORIGIN;
        let res = validateEnv({ exitOnError: false });
        assert.strictEqual(res.valid, false);
        assert.ok(res.errors.some((e) => e.includes('MONGO_URI')));
        assert.ok(res.errors.some((e) => e.includes('JWT_SECRET')));
        assert.ok(res.errors.some((e) => e.includes('CORS_ORIGIN')));

        process.env.MONGO_URI = 'mongodb+srv://cluster.example.net/db';
        process.env.JWT_SECRET = 'short_secret';
        process.env.CORS_ORIGIN = 'http://localhost:5173';
        res = validateEnv({ exitOnError: false });
        assert.strictEqual(res.valid, false);
        assert.ok(res.errors.some((e) => e.includes('32 characters')));
        assert.ok(res.errors.some((e) => e.includes('https://')));
        assert.ok(res.errors.some((e) => e.includes('localhost')));

        process.env.JWT_SECRET = 'alumnisphere_super_secret_jwt_key_prod_2024';
        process.env.CORS_ORIGIN = '*';
        res = validateEnv({ exitOnError: false });
        assert.strictEqual(res.valid, false);
        assert.ok(res.errors.some((e) => e.includes('placeholder')));
        assert.ok(res.errors.some((e) => e.includes('wildcard')));

        process.env.JWT_SECRET = TEST_SECRET;
        process.env.CORS_ORIGIN = 'https://alumni-sphere-six.vercel.app';
        res = validateEnv({ exitOnError: false });
        assert.strictEqual(res.valid, true);
      } finally {
        process.env = saved;
      }
    });

    // 2. CORS rules
    await runTest('CORS allows configured prod origin and blocks localhost/unknown in production', async () => {
      const saved = { ...process.env };
      try {
        process.env.NODE_ENV = 'production';
        process.env.CORS_ORIGIN = 'https://alumni-sphere-six.vercel.app';
        assert.strictEqual(isOriginAllowed('https://alumni-sphere-six.vercel.app'), true);
        assert.strictEqual(isOriginAllowed('http://localhost:5173'), false);
        assert.strictEqual(isOriginAllowed('https://evil.example'), false);

        process.env.NODE_ENV = 'development';
        assert.strictEqual(isOriginAllowed('http://localhost:5173'), true);
      } finally {
        process.env = saved;
      }

      const corsBlocked = await request(baseUrl, '/api/health', {
        headers: { Origin: 'https://evil.example' },
      });
      assert.strictEqual(corsBlocked.status, 403);
    });

    // 3. Helmet security headers
    await runTest('Helmet sets security headers and removes X-Powered-By', async () => {
      const r = await request(baseUrl, '/api/health');
      assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
      assert.strictEqual(r.headers.get('x-frame-options'), 'DENY');
      assert.strictEqual(r.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
      assert.strictEqual(r.headers.get('x-powered-by'), null);
      assert.ok(r.headers.get('content-security-policy'));
      // Health check must not leak nodeEnv and must return 503 when DB disconnected
      assert.strictEqual(r.status, 503);
      assert.strictEqual(r.json.nodeEnv, undefined);
    });

    // 4. Registration & Admin privilege escalation block
    await runTest('Registration allows student/alumni and blocks admin self-registration with 403', async () => {
      const adminAttempt = await request(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: { name: 'Attacker', email: 'att@example.com', password: testPassword, role: 'admin' },
      });
      assert.strictEqual(adminAttempt.status, 403);

      const invalidRole = await request(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: { name: 'Attacker', email: 'att2@example.com', password: testPassword, role: 'superadmin' },
      });
      assert.strictEqual(invalidRole.status, 400);

      const okAlumni = await request(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: { name: 'New Alumni', email: 'newalumni@example.com', password: testPassword, role: 'alumni' },
      });
      assert.strictEqual(okAlumni.status, 201);
      assert.strictEqual(okAlumni.json.user.role, 'alumni');
      assert.strictEqual(okAlumni.json.user.password, undefined);
    });

    // 5. Authentication & JWT validation
    await runTest('JWT auth allows valid student/alumni tokens and rejects missing/tampered/expired tokens', async () => {
      const noToken = await request(baseUrl, '/api/auth/me');
      assert.strictEqual(noToken.status, 401);

      const badSecret = await request(baseUrl, '/api/auth/me', {
        headers: { Authorization: `Bearer ${wrongSecretToken}` },
      });
      assert.strictEqual(badSecret.status, 401);

      const expired = await request(baseUrl, '/api/auth/me', {
        headers: { Authorization: `Bearer ${expiredToken}` },
      });
      assert.strictEqual(expired.status, 401);

      const malformed = await request(baseUrl, '/api/auth/me', {
        headers: { Authorization: 'Bearer not-a-jwt' },
      });
      assert.strictEqual(malformed.status, 401);

      const badIdPayload = await request(baseUrl, '/api/auth/me', {
        headers: { Authorization: `Bearer ${nonObjectIdToken}` },
      });
      assert.strictEqual(badIdPayload.status, 401);

      const okStudent = await request(baseUrl, '/api/auth/me', {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(okStudent.status, 200);
      assert.strictEqual(okStudent.json.user.role, 'student');

      const okAlumni = await request(baseUrl, '/api/auth/me', {
        headers: { Authorization: `Bearer ${alumniToken}` },
      });
      assert.strictEqual(okAlumni.status, 200);
      assert.strictEqual(okAlumni.json.user.role, 'alumni');
    });

    // 6. Admin authorization & last-admin demotion protection
    await runTest('Admin endpoints deny students/alumni with 403, allow admin, and block last-admin demotion', async () => {
      const studentHit = await request(baseUrl, '/api/users/admin/users', {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(studentHit.status, 403);

      const alumniHit = await request(baseUrl, '/api/users/admin/users', {
        headers: { Authorization: `Bearer ${alumniToken}` },
      });
      assert.strictEqual(alumniHit.status, 403);

      const adminHit = await request(baseUrl, '/api/users/admin/users', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(adminHit.status, 200);

      const selfDemote = await request(baseUrl, `/api/users/admin/${ADMIN_ID}/role`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { role: 'student' },
      });
      assert.strictEqual(selfDemote.status, 400);
    });

    // 7. Notification IDOR protection
    await runTest('Notification markAsRead blocks cross-user IDOR with 404 and allows owner', async () => {
      const badId = await request(baseUrl, '/api/notifications/invalid-id/read', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(badId.status, 400);

      const idor = await request(baseUrl, `/api/notifications/${NOTIF_OTHER_ID}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(idor.status, 404);
      assert.strictEqual(notifsDb.get(NOTIF_OTHER_ID).read, false);

      const ownerOk = await request(baseUrl, `/api/notifications/${NOTIF_OWN_ID}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(ownerOk.status, 200);
      assert.strictEqual(notifsDb.get(NOTIF_OWN_ID).read, true);
    });

    // 8. NoSQL injection, regex escaping, and pagination limits
    await runTest('Blocks MongoDB operators, non-string params, invalid ObjectIds, and abusive pagination', async () => {
      assert.strictEqual(escapeRegex('a.*+?^${}()|[]\\b'), 'a\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\b');
      assert.strictEqual(hasMongoOperator({ role: { $ne: 'student' } }), true);
      assert.strictEqual(hasMongoOperator({ 'a.b': 1 }), true);
      assert.strictEqual(isValidObjectId('not-24-hex!!'), false);

      const opQuery = await request(baseUrl, '/api/users?role[$ne]=student', {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(opQuery.status, 400);

      const opOpp = await request(baseUrl, '/api/opportunities?type[$gt]=', {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(opOpp.status, 400);

      const arrSearch = await request(baseUrl, '/api/users?search=a&search=b', {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(arrSearch.status, 400);

      const hugeLimit = await request(baseUrl, '/api/users?limit=99999', {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(hugeLimit.status, 400);

      const negPage = await request(baseUrl, '/api/users?page=-1', {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(negPage.status, 400);

      const badUserId = await request(baseUrl, '/api/users/invalid-id', {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(badUserId.status, 400);

      const opBody = await request(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: { $ne: '' }, password: 'x' },
      });
      assert.strictEqual(opBody.status, 400);
    });

    // 9. User data projections (no email/bookmarks/connections leakage)
    await runTest('User endpoints never leak email, password, bookmarks, or other users connections', async () => {
      const listRes = await request(baseUrl, '/api/users', {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(listRes.status, 200);
      assert.ok(listRes.json.users.length > 0);
      for (const u of listRes.json.users) {
        assert.strictEqual(u.email, undefined);
        assert.strictEqual(u.password, undefined);
        assert.strictEqual(u.bookmarks, undefined);
        assert.strictEqual(u.connections, undefined);
      }

      const otherProfile = await request(baseUrl, `/api/users/${ALUMNI_ID}`, {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(otherProfile.status, 200);
      assert.strictEqual(otherProfile.json.user.email, undefined);
      assert.strictEqual(otherProfile.json.user.password, undefined);
      assert.strictEqual(otherProfile.json.user.bookmarks, undefined);
      assert.strictEqual(otherProfile.json.user.connections, undefined);
      assert.strictEqual(otherProfile.json.user.connectionsCount, 2);

      const selfProfile = await request(baseUrl, `/api/users/${STUDENT_ID}`, {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(selfProfile.status, 200);
      assert.strictEqual(selfProfile.json.user.email, 'student@example.edu');
      assert.strictEqual(selfProfile.json.user.password, undefined);

      const lb = await request(baseUrl, '/api/users/leaderboard', {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(lb.status, 200);
      for (const u of lb.json.leaderboard) {
        assert.strictEqual(u.email, undefined);
        assert.strictEqual(u.password, undefined);
        assert.strictEqual(u.bookmarks, undefined);
      }

      const conn = await request(baseUrl, '/api/connections', {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      assert.strictEqual(conn.status, 200);
      assert.ok(
        conn.json.connections === undefined ||
          conn.json.connections.every((c) => c.email === undefined)
      );
    });

    // 10. Message attachment security & text messaging preservation
    await runTest('Rejects data/javascript/HTML/SVG/oversized attachments while preserving text chat', async () => {
      assert.strictEqual(validateAttachment({ url: 'javascript:alert(1)' }).valid, false);
      assert.strictEqual(validateAttachment({ url: 'data:text/html;base64,PHNjcmlwdD4=' }).valid, false);
      assert.strictEqual(validateAttachment({ url: 'data:image/svg+xml;base64,PHN2Zz4=' }).valid, false);
      assert.strictEqual(validateAttachment({ url: 'https://example.com/file.pdf', fileName: 'x.html' }).valid, false);

      // Oversized base64 payload with spoofed client fileSize=10
      const oversizedBase64 = Buffer.alloc(MAX_ATTACHMENT_BYTES + 1024, 'a').toString('base64');
      const sizeCheck = validateAttachment({
        url: `data:image/png;base64,${oversizedBase64}`,
        fileName: 'big.png',
        fileType: 'image/png',
        fileSize: 10,
      });
      assert.strictEqual(sizeCheck.valid, false);
      assert.ok(sizeCheck.error.includes('exceeds maximum allowed size'));

      // REST endpoint rejects inline attachment
      const restAttach = await request(baseUrl, '/api/messages', {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentToken}` },
        body: {
          receiver: ALUMNI_ID,
          content: 'check this',
          attachment: { url: 'data:image/png;base64,iVBORw0KGgo=', fileName: 'a.png', fileType: 'image/png', fileSize: 8 },
        },
      });
      assert.strictEqual(restAttach.status, 400);

      // Normal text message succeeds
      const textOk = await request(baseUrl, '/api/messages', {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentToken}` },
        body: { receiver: ALUMNI_ID, content: 'Hello mentor!' },
      });
      assert.strictEqual(textOk.status, 201);
      assert.strictEqual(textOk.json.message.content, 'Hello mentor!');
    });

    // 10b. Legitimate content resembling SQL/XSS strings is not falsely blocked & X-Request-Id is set
    await runTest('Allows legitimate content resembling SQL/XSS and redacts security logs', async () => {
      const trickyText = "Let's discuss SELECT * FROM users WHERE name = 'O'Brien' and <script> tags.";
      const res = await request(baseUrl, '/api/messages', {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentToken}` },
        body: { receiver: ALUMNI_ID, content: trickyText },
      });
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.json.message.content, trickyText);
      assert.ok(res.headers.get('x-request-id'), 'Expected X-Request-Id response header');

      const prevSilent = process.env.SECURITY_LOG_SILENT;
      process.env.SECURITY_LOG_SILENT = 'true';
      const logged = logSecurityEvent({
        event: 'TEST_REDACTION',
        level: 'info',
        outcome: 'ok',
        meta: {
          role: 'student',
          password: 'secret-password',
          refreshToken: 'secret-refresh',
          cookie: 'as_refresh=abc',
          authorization: 'Bearer xyz',
          email: 'user@example.com',
          message: 'private text',
        },
      });
      process.env.SECURITY_LOG_SILENT = prevSilent || '';
      assert.strictEqual(logged.meta.role, 'student');
      assert.strictEqual(logged.meta.password, undefined);
      assert.strictEqual(logged.meta.refreshToken, undefined);
      assert.strictEqual(logged.meta.cookie, undefined);
      assert.strictEqual(logged.meta.authorization, undefined);
      assert.strictEqual(logged.meta.email, undefined);
      assert.strictEqual(logged.meta.message, undefined);
    });

    // 11. Demo seeding production guards
    await runTest('seed-demo.js and seed.js refuse to run in production or without opt-in flag', async () => {
      const seedDemoProd = spawnSync(process.execPath, [path.join(__dirname, 'seed-demo.js'), '--confirm-dev-seed'], {
        env: { ...process.env, NODE_ENV: 'production', ALLOW_DEMO_SEED: 'true', DEMO_USER_PASSWORD: 'StrongDevPassword1!' },
        encoding: 'utf8',
      });
      assert.strictEqual(seedDemoProd.status, 1);

      const seedDemoNoFlag = spawnSync(process.execPath, [path.join(__dirname, 'seed-demo.js')], {
        env: { ...process.env, NODE_ENV: 'development', ALLOW_DEMO_SEED: 'false' },
        encoding: 'utf8',
      });
      assert.strictEqual(seedDemoNoFlag.status, 1);

      const seedProd = spawnSync(process.execPath, [path.join(__dirname, 'seed.js'), '--force', '--confirm-dev-seed'], {
        env: { ...process.env, NODE_ENV: 'production', ALLOW_DEMO_SEED: 'true', DEMO_USER_PASSWORD: 'StrongDevPassword1!' },
        encoding: 'utf8',
      });
      assert.strictEqual(seedProd.status, 1);
    });

    // 12. Auth rate limiting (must run last for this IP window)
    await runTest('Auth login endpoint enforces strict rate limiting (429 after 5 attempts)', async () => {
      const statuses = [];
      let lastHeaders = null;
      for (let i = 0; i < 6; i++) {
        const res = await request(baseUrl, '/api/auth/login', {
          method: 'POST',
          body: { email: 'student@example.edu', password: 'wrong-password' },
        });
        statuses.push(res.status);
        lastHeaders = res.headers;
      }
      // Earlier tests in this run already consumed part of the 5-request auth window
      // (3 register calls + 1 login call), so we assert on the limiter's behaviour, not a fresh window.
      assert.ok(statuses.includes(429), `Expected a 429 response, got ${statuses.join(',')}`);
      const first429 = statuses.indexOf(429);
      assert.ok(statuses.slice(first429).every((s) => s === 429), 'All requests after the limit must stay blocked');
      assert.ok(statuses.slice(0, first429).every((s) => s === 401), 'Requests before the limit must reach the controller (401)');
      assert.strictEqual(lastHeaders.get('ratelimit-limit'), '5');
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(`\n========================================`);
  console.log(`🔒 SECURITY TEST RESULTS: ${passed} / ${passed + failed} passed`);
  console.log(`========================================\n`);

  if (failed > 0) process.exit(1);
})();
