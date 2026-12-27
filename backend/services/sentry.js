/**
 * Environment-controlled Sentry error-reporting service for the backend.
 * Inactive unless SENTRY_DSN is configured. Scrubs sensitive headers, cookies,
 * tokens, emails, and request bodies before transmission.
 */
let sentryClient = null;

const SENSITIVE_HEADER_KEYS = ['authorization', 'cookie', 'set-cookie', 'x-csrf-token', 'x-turnstile-token'];

const scrubUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string') return rawUrl;
  try {
    const qIdx = rawUrl.indexOf('?');
    return qIdx >= 0 ? `${rawUrl.slice(0, qIdx)}?[REDACTED]` : rawUrl;
  } catch {
    return '[REDACTED]';
  }
};

const scrubEvent = (event) => {
  if (!event || typeof event !== 'object') return event;

  if (event.request) {
    if (event.request.url) event.request.url = scrubUrl(event.request.url);
    delete event.request.query_string;
    if (event.request.headers && typeof event.request.headers === 'object') {
      for (const key of Object.keys(event.request.headers)) {
        if (SENSITIVE_HEADER_KEYS.includes(key.toLowerCase())) {
          event.request.headers[key] = '[REDACTED]';
        }
      }
    }
    delete event.request.cookies;
    delete event.request.data;
  }

  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs.map((b) => {
      if (!b || typeof b !== 'object') return b;
      const next = { ...b };
      if (next.data && typeof next.data === 'object') {
        const d = { ...next.data };
        if (d.url) d.url = scrubUrl(d.url);
        delete d.body;
        delete d.token;
        delete d.password;
        next.data = d;
      }
      return next;
    });
  }

  if (event.user) {
    delete event.user.email;
    delete event.user.username;
    delete event.user.ip_address;
  }

  return event;
};

const initSentry = () => {
  const dsn = typeof process.env.SENTRY_DSN === 'string' ? process.env.SENTRY_DSN.trim() : '';
  if (!dsn) {
    return { enabled: false, reason: 'SENTRY_DSN not configured' };
  }

  try {
    // eslint-disable-next-line global-require
    const Sentry = require('@sentry/node');
    Sentry.init({
      dsn,
      environment: process.env.NODE_ENV || 'development',
      tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE) || 0.1,
      sendDefaultPii: false,
      beforeSend: scrubEvent,
    });
    sentryClient = Sentry;
    return { enabled: true };
  } catch (err) {
    return { enabled: false, reason: err.message };
  }
};

const captureException = (error, context = {}) => {
  if (!sentryClient || !error) return;
  try {
    sentryClient.withScope((scope) => {
      if (context.requestId) scope.setTag('requestId', String(context.requestId));
      if (context.event) scope.setTag('event', String(context.event));
      sentryClient.captureException(error);
    });
  } catch {
    // Never break request flow if telemetry fails
  }
};

module.exports = {
  initSentry,
  captureException,
  scrubEvent,
};
