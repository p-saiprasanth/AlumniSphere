const REFRESH_COOKIE_NAME = 'as_refresh';
const CSRF_COOKIE_NAME = 'as_csrf';

/**
 * Safely parses HTTP Cookie header without external dependencies.
 */
const parseCookies = (cookieHeader) => {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = pair.slice(0, eqIndex).trim();
    const rawVal = pair.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
};

const getCookieOptions = ({ httpOnly = true, path = '/', maxAgeMs = undefined } = {}) => {
  const isProd = process.env.NODE_ENV === 'production';
  const configuredSameSite = (process.env.COOKIE_SAMESITE || '').trim().toLowerCase();
  // Cross-origin deployments (e.g. vercel.app -> onrender.com) can set COOKIE_SAMESITE=none
  const sameSite = ['lax', 'strict', 'none'].includes(configuredSameSite)
    ? configuredSameSite
    : isProd
      ? 'none'
      : 'lax';

  // SameSite=None strictly requires Secure in browsers
  const secure = sameSite === 'none' ? true : isProd;

  const options = {
    httpOnly,
    secure,
    sameSite,
    path,
  };

  if (typeof maxAgeMs === 'number') {
    options.maxAge = maxAgeMs;
  }

  return options;
};

const setRefreshCookie = (res, rawToken, { rememberMe = true, maxAgeMs } = {}) => {
  const options = getCookieOptions({
    httpOnly: true,
    path: '/api/auth',
    maxAgeMs: rememberMe ? maxAgeMs : undefined,
  });
  res.cookie(REFRESH_COOKIE_NAME, rawToken, options);
};

const clearRefreshCookie = (res) => {
  const options = getCookieOptions({ httpOnly: true, path: '/api/auth' });
  res.clearCookie(REFRESH_COOKIE_NAME, options);
};

const setCsrfCookie = (res, csrfToken, { rememberMe = true, maxAgeMs } = {}) => {
  const options = getCookieOptions({
    httpOnly: false, // Intentionally readable by same-origin JS for double-submit if used
    path: '/',
    maxAgeMs: rememberMe ? maxAgeMs : undefined,
  });
  res.cookie(CSRF_COOKIE_NAME, csrfToken, options);
};

const clearCsrfCookie = (res) => {
  const options = getCookieOptions({ httpOnly: false, path: '/' });
  res.clearCookie(CSRF_COOKIE_NAME, options);
};

module.exports = {
  REFRESH_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  parseCookies,
  getCookieOptions,
  setRefreshCookie,
  clearRefreshCookie,
  setCsrfCookie,
  clearCsrfCookie,
};
