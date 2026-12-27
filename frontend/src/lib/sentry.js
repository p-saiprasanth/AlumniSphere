import * as Sentry from '@sentry/react';

/**
 * Environment-controlled Sentry browser SDK initialization.
 * Inactive unless VITE_SENTRY_DSN is set.
 * Session Replay and default PII collection are strictly disabled.
 */
const scrubUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string') return rawUrl;
  const qIdx = rawUrl.indexOf('?');
  return qIdx >= 0 ? `${rawUrl.slice(0, qIdx)}?[REDACTED]` : rawUrl;
};

export const initFrontendSentry = () => {
  const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
  if (!dsn) return false;

  Sentry.init({
    dsn,
    environment: import.meta.env.MODE || 'production',
    tracesSampleRate: Number(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE) || 0.1,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    sendDefaultPii: false,
    beforeSend(event) {
      if (event.request) {
        if (event.request.url) event.request.url = scrubUrl(event.request.url);
        delete event.request.query_string;
        delete event.request.cookies;
        delete event.request.data;
        if (event.request.headers) {
          delete event.request.headers.Authorization;
          delete event.request.headers.Cookie;
          delete event.request.headers['X-CSRF-Token'];
        }
      }
      if (Array.isArray(event.breadcrumbs)) {
        event.breadcrumbs = event.breadcrumbs.map((b) => {
          if (!b || typeof b !== 'object' || !b.data) return b;
          const d = { ...b.data };
          if (d.url) d.url = scrubUrl(d.url);
          if (d.to) d.to = scrubUrl(d.to);
          if (d.from) d.from = scrubUrl(d.from);
          delete d.body;
          delete d.token;
          return { ...b, data: d };
        });
      }
      if (event.user) {
        delete event.user.email;
        delete event.user.username;
        delete event.user.ip_address;
      }
      return event;
    },
  });

  return true;
};

export const captureFrontendException = (error, context = {}) => {
  if (!import.meta.env.VITE_SENTRY_DSN?.trim() || !error) return;
  Sentry.captureException(error, { extra: context });
};
