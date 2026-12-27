const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const ActionToken = require('../models/ActionToken');
const { isValidEmail, parseString } = require('../utils/validation');
const { SELF_USER_FIELDS, SHORT_USER_FIELDS } = require('../utils/projections');
const {
  REFRESH_COOKIE_NAME,
  parseCookies,
  setRefreshCookie,
  clearRefreshCookie,
  setCsrfCookie,
  clearCsrfCookie,
} = require('../utils/cookies');
const { logSecurityEvent, sanitizeIp } = require('../utils/securityLogger');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../services/emailService');
const { disconnectUserSockets } = require('../socket');

const ACCESS_TOKEN_EXPIRE = process.env.ACCESS_TOKEN_EXPIRE || '15m';
const REFRESH_TTL_REMEMBER_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const REFRESH_TTL_SESSION_MS = 24 * 60 * 60 * 1000; // 24 hours
const ROTATION_GRACE_WINDOW_MS = 5000; // 5s grace window prevents false-positive reuse on simultaneous multi-tab refresh
const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const MAX_FAILED_LOGIN_ATTEMPTS = 10;
const ACCOUNT_LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes

const hashToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken)).digest('hex');

const generateAccessToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      ver: user.tokenVersion || 0,
      typ: 'access',
    },
    process.env.JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRE }
  );
};

const createActionToken = async ({ userId, type, ttlMs }) => {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  await ActionToken.deleteMany({ user: userId, type, usedAt: null });
  await ActionToken.create({
    user: userId,
    type,
    tokenHash,
    expiresAt: new Date(Date.now() + ttlMs),
  });
  return rawToken;
};

const createRefreshSession = async ({ user, req, res, rememberMe = true, familyId = null }) => {
  const rawRefresh = crypto.randomBytes(48).toString('base64url');
  const tokenHash = hashToken(rawRefresh);
  const csrfToken = crypto.randomBytes(24).toString('base64url');
  const ttlMs = rememberMe ? REFRESH_TTL_REMEMBER_MS : REFRESH_TTL_SESSION_MS;
  const sessionFamilyId = familyId || crypto.randomUUID();
  const userAgent = typeof req.headers['user-agent'] === 'string'
    ? req.headers['user-agent'].slice(0, 200)
    : '';
  const ip = sanitizeIp(req.ip || req.socket?.remoteAddress);

  await RefreshToken.create({
    user: user._id,
    tokenHash,
    familyId: sessionFamilyId,
    expiresAt: new Date(Date.now() + ttlMs),
    rememberMe: Boolean(rememberMe),
    userAgent,
    ip,
  });

  setRefreshCookie(res, rawRefresh, { rememberMe: Boolean(rememberMe), maxAgeMs: ttlMs });
  setCsrfCookie(res, csrfToken, { rememberMe: Boolean(rememberMe), maxAgeMs: ttlMs });

  return { tokenHash, familyId: sessionFamilyId, csrfToken };
};

const formatUserResponse = (user) => {
  return {
    id: user._id,
    _id: user._id,
    name: user.name,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    role: user.role,
    avatar: user.avatar,
    headline: user.headline,
    bio: user.bio,
    course: user.course,
    skills: user.skills || [],
    industry: user.industry,
    company: user.company,
    location: user.location,
    experience: user.experience,
    graduationYear: user.graduationYear,
    connections: user.connections || [],
    bookmarks: user.bookmarks || [],
    profileViews: user.profileViews || 0,
    profileStrength:
      user.profileStrength !== undefined
        ? user.profileStrength
        : typeof user.getProfileStrength === 'function'
          ? user.getProfileStrength()
          : 50,
  };
};

// @desc    Register user
// @route   POST /api/auth/register
exports.register = async (req, res) => {
  try {
    const { name, email, password, role, skills, industry, course, graduationYear, headline } = req.body || {};

    const nameCheck = parseString(name, { fieldName: 'Name', maxLength: 100, allowEmpty: false });
    if (!nameCheck.ok) {
      return res.status(400).json({ message: nameCheck.error });
    }

    const emailCheck = parseString(email, { fieldName: 'Email', maxLength: 254, allowEmpty: false });
    if (!emailCheck.ok || !isValidEmail(emailCheck.value)) {
      return res.status(400).json({ message: 'Please provide a valid email address' });
    }
    const cleanEmail = emailCheck.value.toLowerCase();

    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return res.status(400).json({ message: 'Password must be between 6 and 128 characters long' });
    }

    let assignedRole = 'student';
    if (role !== undefined && role !== null && role !== '') {
      if (typeof role !== 'string') {
        return res.status(400).json({ message: 'Invalid role' });
      }
      const normalizedRole = role.trim().toLowerCase();
      if (normalizedRole === 'admin') {
        logSecurityEvent({
          event: 'AUTH_REGISTER_BLOCKED',
          level: 'warn',
          outcome: 'denied',
          req,
          statusCode: 403,
          reason: 'Attempted admin self-registration',
        });
        return res.status(403).json({ message: 'Admin accounts cannot be created through public registration' });
      }
      if (!['student', 'alumni'].includes(normalizedRole)) {
        return res.status(400).json({ message: 'Role must be either student or alumni' });
      }
      assignedRole = normalizedRole;
    }

    const industryCheck = parseString(industry, { fieldName: 'Industry', maxLength: 100 });
    const courseCheck = parseString(course, { fieldName: 'Course', maxLength: 150 });
    const headlineCheck = parseString(headline, { fieldName: 'Headline', maxLength: 200 });
    if (!industryCheck.ok) return res.status(400).json({ message: industryCheck.error });
    if (!courseCheck.ok) return res.status(400).json({ message: courseCheck.error });
    if (!headlineCheck.ok) return res.status(400).json({ message: headlineCheck.error });

    let cleanSkills = [];
    if (skills !== undefined) {
      if (!Array.isArray(skills) || skills.length > 30) {
        return res.status(400).json({ message: 'Skills must be an array of up to 30 items' });
      }
      cleanSkills = skills
        .filter((s) => typeof s === 'string')
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s.length <= 50);
    }

    let parsedGradYear = null;
    if (graduationYear !== undefined && graduationYear !== null && graduationYear !== '') {
      const year = Number(graduationYear);
      if (!Number.isInteger(year) || year < 1950 || year > 2100) {
        return res.status(400).json({ message: 'Graduation year must be between 1950 and 2100' });
      }
      parsedGradYear = year;
    }

    const existingUser = await User.findOne({ email: cleanEmail }).select('_id');
    if (existingUser) {
      return res.status(400).json({ message: 'An account with this email address already exists' });
    }

    const user = await User.create({
      name: nameCheck.value,
      email: cleanEmail,
      password,
      role: assignedRole,
      skills: cleanSkills,
      industry: industryCheck.value,
      course: courseCheck.value,
      graduationYear: parsedGradYear,
      headline: headlineCheck.value,
      emailVerified: false,
      lastVerificationEmailSentAt: new Date(),
    });

    const accessToken = generateAccessToken(user);
    const { csrfToken } = await createRefreshSession({ user, req, res, rememberMe: true });

    // Create hashed verification token & dispatch email best-effort (never log token/link)
    let verificationEmailSent = false;
    try {
      if (typeof ActionToken.create === 'function') {
        const rawVerify = await createActionToken({
          userId: user._id,
          type: 'verify_email',
          ttlMs: VERIFY_TOKEN_TTL_MS,
        });
        const mailResult = await sendVerificationEmail({
          to: user.email,
          name: user.name,
          rawToken: rawVerify,
        });
        verificationEmailSent = Boolean(mailResult?.delivered);
      }
    } catch {
      // Do not fail registration if email provider is unconfigured
    }

    logSecurityEvent({
      event: 'AUTH_REGISTER_SUCCESS',
      level: 'info',
      outcome: 'success',
      req,
      userId: user._id,
      statusCode: 201,
      meta: { role: assignedRole },
    });

    return res.status(201).json({
      token: accessToken,
      accessToken,
      csrfToken,
      verificationEmailSent,
      user: formatUserResponse(user),
    });
  } catch (error) {
    console.error('Register error:', error.message);
    if (error.code === 11000) {
      return res.status(400).json({ message: 'An account with this email address already exists' });
    }
    return res.status(500).json({ message: 'Server error during registration' });
  }
};

// @desc    Login user
// @route   POST /api/auth/login
exports.login = async (req, res) => {
  try {
    const { email, password, rememberMe } = req.body || {};

    const emailCheck = parseString(email, { fieldName: 'Email', maxLength: 254, allowEmpty: false });
    if (!emailCheck.ok || !isValidEmail(emailCheck.value) || typeof password !== 'string' || password.length === 0) {
      return res.status(400).json({ message: 'Please provide a valid email and password' });
    }

    const cleanEmail = emailCheck.value.toLowerCase();
    const user = await User.findOne({ email: cleanEmail });
    if (!user) {
      logSecurityEvent({
        event: 'AUTH_LOGIN_FAILED',
        level: 'warn',
        outcome: 'denied',
        req,
        statusCode: 401,
        reason: 'Account not found',
      });
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (user.suspended === true) {
      logSecurityEvent({
        event: 'AUTH_ACCOUNT_SUSPENDED',
        level: 'warn',
        outcome: 'denied',
        req,
        userId: user._id,
        statusCode: 403,
        reason: 'Suspended account login attempt',
      });
      return res.status(403).json({ message: 'Your account has been suspended.' });
    }

    // Per-account brute-force backoff lock (generic message prevents confirming lock status externally)
    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      logSecurityEvent({
        event: 'AUTH_LOGIN_LOCKED',
        level: 'warn',
        outcome: 'denied',
        req,
        userId: user._id,
        statusCode: 429,
        reason: 'Account temporarily locked after repeated failures',
      });
      return res.status(429).json({
        message: 'Too many failed login attempts. Please wait 15 minutes before trying again.',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      if (typeof User.updateOne === 'function') {
        await User.updateOne(
          { _id: user._id },
          {
            $set: {
              failedLoginAttempts: nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS ? 0 : nextAttempts,
              lockUntil:
                nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS
                  ? new Date(Date.now() + ACCOUNT_LOCK_DURATION_MS)
                  : null,
            },
          }
        );
      }
      logSecurityEvent({
        event: 'AUTH_LOGIN_FAILED',
        level: 'warn',
        outcome: 'denied',
        req,
        userId: user._id,
        statusCode: 401,
        reason: 'Invalid credentials',
      });
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if ((user.failedLoginAttempts || 0) > 0 || user.lockUntil) {
      if (typeof User.updateOne === 'function') {
        await User.updateOne(
          { _id: user._id },
          { $set: { failedLoginAttempts: 0, lockUntil: null } }
        );
      }
    }

    const accessToken = generateAccessToken(user);
    const shouldRemember = rememberMe !== false;
    const { csrfToken } = await createRefreshSession({
      user,
      req,
      res,
      rememberMe: shouldRemember,
    });

    logSecurityEvent({
      event: 'AUTH_LOGIN_SUCCESS',
      level: 'info',
      outcome: 'success',
      req,
      userId: user._id,
      statusCode: 200,
    });

    return res.json({
      token: accessToken,
      accessToken,
      csrfToken,
      user: formatUserResponse(user),
    });
  } catch (error) {
    console.error('Login error:', error.message);
    return res.status(500).json({ message: 'Server error during login' });
  }
};

// @desc    Atomic refresh-token rotation with multi-tab grace window & reuse detection
// @route   POST /api/auth/refresh
exports.refresh = async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const rawRefresh = cookies[REFRESH_COOKIE_NAME];

    if (!rawRefresh || typeof rawRefresh !== 'string' || rawRefresh.length < 32) {
      clearRefreshCookie(res);
      clearCsrfCookie(res);
      return res.status(401).json({ message: 'No active session. Please sign in.' });
    }

    const tokenHash = hashToken(rawRefresh);
    const now = new Date();

    // Atomic claim prevents two concurrent tabs from both rotating the same refresh token
    let claimed = null;
    if (typeof RefreshToken.findOneAndUpdate === 'function') {
      claimed = await RefreshToken.findOneAndUpdate(
        { tokenHash, revokedAt: null, expiresAt: { $gt: now } },
        { $set: { revokedAt: now, revokedReason: 'rotated' } },
        { returnDocument: 'before' }
      );
    }

    if (!claimed) {
      const existing = await RefreshToken.findOne({ tokenHash });
      if (!existing) {
        clearRefreshCookie(res);
        clearCsrfCookie(res);
        return res.status(401).json({ message: 'Invalid session. Please sign in again.' });
      }

      if (existing.expiresAt && existing.expiresAt.getTime() <= now.getTime()) {
        clearRefreshCookie(res);
        clearCsrfCookie(res);
        return res.status(401).json({ message: 'Session expired. Please sign in again.' });
      }

      // Check tight multi-tab rotation grace window (avoids false-positive family kill on concurrent refresh)
      if (
        existing.revokedReason === 'rotated' &&
        existing.revokedAt &&
        now.getTime() - existing.revokedAt.getTime() <= ROTATION_GRACE_WINDOW_MS
      ) {
        return res.status(409).json({
          code: 'REFRESH_RACE',
          message: 'Session refresh already in progress.',
        });
      }

      // Outside grace window or explicitly revoked -> REUSE DETECTED: revoke entire family!
      if (existing.revokedAt) {
        await RefreshToken.updateMany(
          { familyId: existing.familyId, revokedAt: null },
          { $set: { revokedAt: now, revokedReason: 'reuse_detected' } }
        );
        disconnectUserSockets(existing.user, 'session_compromised');
        clearRefreshCookie(res);
        clearCsrfCookie(res);
        logSecurityEvent({
          event: 'AUTH_REFRESH_REUSE_DETECTED',
          level: 'error',
          outcome: 'revoked_family',
          req,
          userId: existing.user,
          statusCode: 401,
          reason: 'Previously rotated refresh token reused',
          meta: { familyId: existing.familyId },
        });
        return res.status(401).json({ message: 'Session compromised. Please sign in again.' });
      }

      clearRefreshCookie(res);
      clearCsrfCookie(res);
      return res.status(401).json({ message: 'Invalid session. Please sign in again.' });
    }

    const user = await User.findById(claimed.user).select(SELF_USER_FIELDS);
    if (!user || user.suspended === true) {
      await RefreshToken.updateMany(
        { familyId: claimed.familyId, revokedAt: null },
        { $set: { revokedAt: now, revokedReason: user ? 'account_suspended' : 'user_deleted' } }
      );
      clearRefreshCookie(res);
      clearCsrfCookie(res);
      return res.status(401).json({ message: 'Session no longer valid. Please sign in again.' });
    }

    const nextSession = await createRefreshSession({
      user,
      req,
      res,
      rememberMe: claimed.rememberMe !== false,
      familyId: claimed.familyId,
    });

    await RefreshToken.updateOne(
      { _id: claimed._id },
      { $set: { replacedByTokenHash: nextSession.tokenHash } }
    );

    const accessToken = generateAccessToken(user);

    logSecurityEvent({
      event: 'AUTH_REFRESH_SUCCESS',
      level: 'info',
      outcome: 'success',
      req,
      userId: user._id,
      statusCode: 200,
    });

    return res.json({
      token: accessToken,
      accessToken,
      csrfToken: nextSession.csrfToken,
      user: formatUserResponse(user),
    });
  } catch (error) {
    console.error('Refresh error:', error.message);
    return res.status(500).json({ message: 'Server error refreshing session' });
  }
};

// @desc    Logout current session
// @route   POST /api/auth/logout
exports.logout = async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const rawRefresh = cookies[REFRESH_COOKIE_NAME];

    let userId = null;
    if (rawRefresh && typeof rawRefresh === 'string') {
      const tokenHash = hashToken(rawRefresh);
      const stored = await RefreshToken.findOne({ tokenHash });
      if (stored) {
        userId = stored.user;
        await RefreshToken.updateMany(
          { familyId: stored.familyId, revokedAt: null },
          { $set: { revokedAt: new Date(), revokedReason: 'logout' } }
        );
      }
    }

    clearRefreshCookie(res);
    clearCsrfCookie(res);

    logSecurityEvent({
      event: 'AUTH_LOGOUT',
      level: 'info',
      outcome: 'success',
      req,
      userId,
      statusCode: 200,
    });

    return res.json({ message: 'Logged out successfully' });
  } catch {
    clearRefreshCookie(res);
    clearCsrfCookie(res);
    return res.status(200).json({ message: 'Logged out successfully' });
  }
};

// @desc    Logout all sessions & immediately disconnect active sockets
// @route   POST /api/auth/logout-all
exports.logoutAll = async (req, res) => {
  try {
    await RefreshToken.updateMany(
      { user: req.user._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'logout_all' } }
    );

    await User.updateOne(
      { _id: req.user._id },
      { $inc: { tokenVersion: 1 } }
    );

    disconnectUserSockets(req.user._id, 'logout_all');
    clearRefreshCookie(res);
    clearCsrfCookie(res);

    logSecurityEvent({
      event: 'AUTH_LOGOUT_ALL',
      level: 'info',
      outcome: 'success',
      req,
      userId: req.user._id,
      statusCode: 200,
    });

    return res.json({ message: 'All sessions have been signed out' });
  } catch (error) {
    console.error('Logout all error:', error.message);
    return res.status(500).json({ message: 'Server error signing out all sessions' });
  }
};

// @desc    Verify email using single-use expiring token
// @route   POST /api/auth/verify-email
exports.verifyEmail = async (req, res) => {
  try {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!rawToken || rawToken.length < 20 || rawToken.length > 256) {
      return res.status(400).json({ message: 'Invalid or expired verification link.' });
    }

    const tokenHash = hashToken(rawToken);
    const now = new Date();
    const record = await ActionToken.findOneAndUpdate(
      { tokenHash, type: 'verify_email', usedAt: null, expiresAt: { $gt: now } },
      { $set: { usedAt: now } },
      { returnDocument: 'before' }
    );

    if (!record) {
      return res.status(400).json({ message: 'Invalid or expired verification link.' });
    }

    await User.updateOne(
      { _id: record.user },
      { $set: { emailVerified: true, emailVerifiedAt: now } }
    );

    logSecurityEvent({
      event: 'EMAIL_VERIFIED',
      level: 'info',
      outcome: 'success',
      req,
      userId: record.user,
      statusCode: 200,
    });

    return res.json({ message: 'Email address verified successfully.' });
  } catch {
    return res.status(500).json({ message: 'Server error verifying email address.' });
  }
};

// @desc    Resend verification email (60s cooldown, generic response)
// @route   POST /api/auth/resend-verification
exports.resendVerification = async (req, res) => {
  const genericMsg = 'If an unverified account matches this email, a verification link has been sent.';
  try {
    const emailCheck = parseString(req.body?.email, { fieldName: 'Email', maxLength: 254, allowEmpty: false });
    if (!emailCheck.ok || !isValidEmail(emailCheck.value)) {
      return res.status(200).json({ message: genericMsg });
    }

    const user = await User.findOne({ email: emailCheck.value.toLowerCase() });
    if (!user || user.emailVerified === true) {
      return res.status(200).json({ message: genericMsg });
    }

    const lastSent = user.lastVerificationEmailSentAt ? user.lastVerificationEmailSentAt.getTime() : 0;
    if (Date.now() - lastSent < RESEND_COOLDOWN_MS) {
      return res.status(200).json({ message: genericMsg });
    }

    await User.updateOne(
      { _id: user._id },
      { $set: { lastVerificationEmailSentAt: new Date() } }
    );

    const rawVerify = await createActionToken({
      userId: user._id,
      type: 'verify_email',
      ttlMs: VERIFY_TOKEN_TTL_MS,
    });
    await sendVerificationEmail({ to: user.email, name: user.name, rawToken: rawVerify });

    return res.status(200).json({ message: genericMsg });
  } catch {
    return res.status(200).json({ message: genericMsg });
  }
};

// @desc    Request password reset (generic response prevents account enumeration)
// @route   POST /api/auth/forgot-password
exports.forgotPassword = async (req, res) => {
  const genericMsg = 'If an account exists for that email address, a password reset link has been sent.';
  try {
    const emailCheck = parseString(req.body?.email, { fieldName: 'Email', maxLength: 254, allowEmpty: false });
    if (!emailCheck.ok || !isValidEmail(emailCheck.value)) {
      return res.status(200).json({ message: genericMsg });
    }

    const user = await User.findOne({ email: emailCheck.value.toLowerCase() });
    if (!user || user.suspended === true) {
      return res.status(200).json({ message: genericMsg });
    }

    const rawReset = await createActionToken({
      userId: user._id,
      type: 'reset_password',
      ttlMs: RESET_TOKEN_TTL_MS,
    });
    await sendPasswordResetEmail({ to: user.email, name: user.name, rawToken: rawReset });

    logSecurityEvent({
      event: 'PASSWORD_RESET_REQUESTED',
      level: 'info',
      outcome: 'success',
      req,
      userId: user._id,
      statusCode: 200,
    });

    return res.status(200).json({ message: genericMsg });
  } catch {
    return res.status(200).json({ message: genericMsg });
  }
};

// @desc    Reset password with single-use hashed token & revoke all sessions/sockets
// @route   POST /api/auth/reset-password
exports.resetPassword = async (req, res) => {
  try {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const newPassword = req.body?.newPassword;

    if (!rawToken || rawToken.length < 20 || rawToken.length > 256) {
      return res.status(400).json({ message: 'Invalid or expired password reset link.' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ message: 'Password must be between 6 and 128 characters long.' });
    }

    const tokenHash = hashToken(rawToken);
    const now = new Date();
    const record = await ActionToken.findOneAndUpdate(
      { tokenHash, type: 'reset_password', usedAt: null, expiresAt: { $gt: now } },
      { $set: { usedAt: now } },
      { returnDocument: 'before' }
    );

    if (!record) {
      return res.status(400).json({ message: 'Invalid or expired password reset link.' });
    }

    const user = await User.findById(record.user);
    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired password reset link.' });
    }

    user.password = newPassword;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    await RefreshToken.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: now, revokedReason: 'password_reset' } }
    );
    disconnectUserSockets(user._id, 'password_reset');

    clearRefreshCookie(res);
    clearCsrfCookie(res);

    logSecurityEvent({
      event: 'PASSWORD_RESET_COMPLETED',
      level: 'info',
      outcome: 'success',
      req,
      userId: user._id,
      statusCode: 200,
    });

    return res.json({ message: 'Password reset successfully. Please sign in with your new password.' });
  } catch {
    return res.status(500).json({ message: 'Server error resetting password.' });
  }
};

// @desc    Get current user
// @route   GET /api/auth/me
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select(SELF_USER_FIELDS)
      .populate('connections', SHORT_USER_FIELDS);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.json({
      user: formatUserResponse(user),
    });
  } catch {
    return res.status(500).json({ message: 'Server error fetching user profile' });
  }
};

// @desc    Change password (revokes all other sessions & rotates current session)
// @route   PUT /api/auth/change-password
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Please provide current and new passwords' });
    }

    if (newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ message: 'New password must be between 6 and 128 characters long' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      logSecurityEvent({
        event: 'AUTH_PASSWORD_CHANGE_FAILED',
        level: 'warn',
        outcome: 'denied',
        req,
        userId: user._id,
        statusCode: 400,
        reason: 'Current password mismatch',
      });
      return res.status(400).json({ message: 'Current password does not match' });
    }

    user.password = newPassword;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    await RefreshToken.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'password_changed' } }
    );
    disconnectUserSockets(user._id, 'password_changed');

    const accessToken = generateAccessToken(user);
    const { csrfToken } = await createRefreshSession({ user, req, res, rememberMe: true });

    logSecurityEvent({
      event: 'AUTH_PASSWORD_CHANGED',
      level: 'info',
      outcome: 'success',
      req,
      userId: user._id,
      statusCode: 200,
    });

    return res.json({
      message: 'Password updated successfully',
      token: accessToken,
      accessToken,
      csrfToken,
    });
  } catch (error) {
    console.error('Change password error:', error.message);
    return res.status(500).json({ message: 'Server error updating password' });
  }
};
