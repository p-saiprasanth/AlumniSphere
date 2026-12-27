const crypto = require('crypto');
const { isOriginAllowed } = require('../config/cors');
const { parseCookies, CSRF_COOKIE_NAME } = require('../utils/cookies');
const { logSecurityEvent } = require('../utils/securityLogger');

const CUSTOM_CSRF_HEADER = 'x-requested-with';
const EXPECTED_CSRF_HEADER_VALUE = 'alumnisphere';

const extractOriginFromReferer = (referer) => {
  if (!referer || typeof referer !== 'string') return '';
  try {
    const parsed = new URL(referer);
    return parsed.origin;
  } catch {
    return '';
  }
};

const timingSafeEqualString = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

/**
 * CSRF & Origin verification middleware for cookie-authenticated state-changing auth routes.
 * Enforces:
 *  1. Origin (or Referer origin) must match the CORS allowlist when provided.
 *  2. Either X-Requested-With: AlumniSphere OR a valid double-submit X-CSRF-Token header
 *     matching the as_csrf cookie (blocks simple cross-site HTML form POSTs).
 */
const verifyCsrf = (req, res, next) => {
  const originHeader = req.headers.origin;
  const refererOrigin = !originHeader ? extractOriginFromReferer(req.headers.referer) : '';
  const sourceOrigin = originHeader || refererOrigin;

  if (sourceOrigin && !isOriginAllowed(sourceOrigin)) {
    logSecurityEvent({
      event: 'AUTH_CSRF_BLOCKED',
      level: 'warn',
      outcome: 'denied',
      req,
      statusCode: 403,
      reason: 'Disallowed request origin',
    });
    return res.status(403).json({ message: 'Forbidden: invalid request origin' });
  }

  const reqWith = typeof req.headers[CUSTOM_CSRF_HEADER] === 'string'
    ? req.headers[CUSTOM_CSRF_HEADER].trim().toLowerCase()
    : '';

  const hasValidCustomHeader = reqWith === EXPECTED_CSRF_HEADER_VALUE || reqWith === 'xmlhttprequest';

  const cookies = parseCookies(req.headers.cookie);
  const csrfCookie = cookies[CSRF_COOKIE_NAME];
  const csrfHeader = typeof req.headers['x-csrf-token'] === 'string' ? req.headers['x-csrf-token'].trim() : '';
  const hasValidDoubleSubmit = Boolean(csrfCookie && csrfHeader && timingSafeEqualString(csrfCookie, csrfHeader));

  if (!hasValidCustomHeader && !hasValidDoubleSubmit) {
    logSecurityEvent({
      event: 'AUTH_CSRF_BLOCKED',
      level: 'warn',
      outcome: 'denied',
      req,
      statusCode: 403,
      reason: 'Missing CSRF header',
    });
    return res.status(403).json({ message: 'Forbidden: missing CSRF verification header' });
  }

  return next();
};

module.exports = { verifyCsrf };
