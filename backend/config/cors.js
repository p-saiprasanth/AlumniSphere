const normalizeOrigin = (origin) => {
  if (typeof origin !== 'string') return '';
  return origin.trim().replace(/\/+$/, '');
};

const isLocalhostOrigin = (origin) => {
  try {
    const parsed = new URL(origin);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
};

const getAllowedOrigins = () => {
  const configured = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map(normalizeOrigin).filter(Boolean)
    : [];

  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    // Strictly allow only explicitly configured non-wildcard, non-localhost origins in production
    return Array.from(new Set(configured.filter((o) => o !== '*' && !isLocalhostOrigin(o))));
  }

  // Development defaults (only when NODE_ENV !== 'production')
  const devDefaults = [
    'http://localhost:5173',
    'http://localhost:3000',
    'http://localhost:5177',
    'http://127.0.0.1:5173',
  ];

  return Array.from(new Set([...devDefaults, ...configured.filter((o) => o !== '*')]));
};

const isOriginAllowed = (origin) => {
  if (!origin) return true; // Non-browser clients (curl, server-to-server, mobile apps)

  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;

  const allowedOrigins = getAllowedOrigins();
  if (allowedOrigins.includes(normalized)) {
    return true;
  }

  // Allow arbitrary localhost ports strictly outside production
  if (process.env.NODE_ENV !== 'production' && isLocalhostOrigin(normalized)) {
    return true;
  }

  return false;
};

const createCorsOptions = () => ({
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    const err = new Error('Not allowed by CORS');
    err.status = 403;
    return callback(err, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-CSRF-Token', 'X-Request-Id', 'X-Turnstile-Token'],
  exposedHeaders: ['X-Request-Id'],
});

module.exports = {
  getAllowedOrigins,
  isOriginAllowed,
  createCorsOptions,
};
