const { logSecurityEvent, sanitizeIp } = require('../utils/securityLogger');

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const isTurnstileEnabled = () => {
  const secret = typeof process.env.TURNSTILE_SECRET_KEY === 'string' ? process.env.TURNSTILE_SECRET_KEY.trim() : '';
  return secret.length > 0;
};

const getExpectedHostnames = () => {
  const raw = typeof process.env.TURNSTILE_EXPECTED_HOSTNAMES === 'string'
    ? process.env.TURNSTILE_EXPECTED_HOSTNAMES
    : '';
  return raw
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
};

/**
 * Creates a Cloudflare Turnstile verification middleware with optional expected action & hostname checks.
 * Disabled in local development unless TURNSTILE_SECRET_KEY is configured.
 * Fails closed (403 / 503) whenever enabled.
 */
const requireTurnstile = ({ action = null } = {}) => async (req, res, next) => {
  if (!isTurnstileEnabled()) {
    return next();
  }

  const token =
    req.body?.turnstileToken ||
    req.body?.['cf-turnstile-response'] ||
    req.headers['x-turnstile-token'];

  if (typeof token !== 'string' || token.trim().length === 0 || token.length > 4096) {
    logSecurityEvent({
      event: 'TURNSTILE_FAILED',
      level: 'warn',
      outcome: 'denied',
      req,
      statusCode: 403,
      reason: 'Missing Turnstile token',
      meta: action ? { action } : undefined,
    });
    return res.status(403).json({ message: 'Human verification failed. Please complete the check and try again.' });
  }

  try {
    const formData = new URLSearchParams();
    formData.append('secret', process.env.TURNSTILE_SECRET_KEY.trim());
    formData.append('response', token.trim());
    const clientIp = sanitizeIp(req.ip || req.socket?.remoteAddress);
    if (clientIp && clientIp !== 'unknown') {
      formData.append('remoteip', clientIp);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      logSecurityEvent({
        event: 'TURNSTILE_FAILED',
        level: 'error',
        outcome: 'error',
        req,
        statusCode: 503,
        reason: `Siteverify returned HTTP ${response.status}`,
      });
      return res.status(503).json({ message: 'Verification service temporarily unavailable.' });
    }

    const result = await response.json();
    if (!result || result.success !== true) {
      logSecurityEvent({
        event: 'TURNSTILE_FAILED',
        level: 'warn',
        outcome: 'denied',
        req,
        statusCode: 403,
        reason: 'Siteverify rejected token',
      });
      return res.status(403).json({ message: 'Human verification failed. Please try again.' });
    }

    // Verify expected action when specified
    if (action && result.action && String(result.action).toLowerCase() !== String(action).toLowerCase()) {
      logSecurityEvent({
        event: 'TURNSTILE_FAILED',
        level: 'warn',
        outcome: 'denied',
        req,
        statusCode: 403,
        reason: 'Turnstile action mismatch',
      });
      return res.status(403).json({ message: 'Human verification failed. Please refresh and try again.' });
    }

    // Verify expected hostname when configured
    const expectedHosts = getExpectedHostnames();
    if (expectedHosts.length > 0) {
      const actualHost = String(result.hostname || '').trim().toLowerCase();
      if (!actualHost || !expectedHosts.includes(actualHost)) {
        logSecurityEvent({
          event: 'TURNSTILE_FAILED',
          level: 'warn',
          outcome: 'denied',
          req,
          statusCode: 403,
          reason: 'Turnstile hostname mismatch',
        });
        return res.status(403).json({ message: 'Human verification failed for this domain.' });
      }
    }

    return next();
  } catch (err) {
    logSecurityEvent({
      event: 'TURNSTILE_FAILED',
      level: 'error',
      outcome: 'error',
      req,
      statusCode: 503,
      reason: err.name === 'AbortError' ? 'Siteverify timeout' : 'Siteverify network error',
    });
    return res.status(503).json({ message: 'Verification service temporarily unavailable.' });
  }
};

const verifyTurnstile = requireTurnstile();

module.exports = {
  isTurnstileEnabled,
  requireTurnstile,
  verifyTurnstile,
};
