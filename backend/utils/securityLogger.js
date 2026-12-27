const crypto = require('crypto');

const SENSITIVE_KEY_PATTERN = /(password|pass|token|secret|cookie|authorization|auth|credential|jwt|apikey|api_key|email|content|body|message|bio|ssn)/i;

const sanitizeIp = (rawIp) => {
  if (!rawIp || typeof rawIp !== 'string') return 'unknown';
  const cleaned = rawIp.trim().replace(/^::ffff:/i, '');
  // Keep valid IP chars only and cap length
  return cleaned.replace(/[^a-fA-F0-9.:]/g, '').slice(0, 45) || 'unknown';
};

const sanitizeMeta = (meta) => {
  if (!meta || typeof meta !== 'object') return undefined;
  const safe = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) continue;
    if (value === null || value === undefined) continue;
    if (typeof value === 'string') {
      safe[key] = value.slice(0, 200);
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      safe[key] = value;
    }
  }
  return Object.keys(safe).length > 0 ? safe : undefined;
};

const getRequestId = (req) => {
  if (req && req.requestId) return req.requestId;
  return crypto.randomUUID();
};

/**
 * Structured JSON security event logger.
 * Never logs passwords, tokens, cookies, auth headers, message content, or full PII.
 */
const logSecurityEvent = ({
  event,
  level = 'info',
  outcome = 'unknown',
  req = null,
  userId = null,
  statusCode = undefined,
  reason = undefined,
  meta = undefined,
}) => {
  const entry = {
    type: 'security_event',
    event: String(event || 'UNKNOWN_EVENT').slice(0, 64),
    level: ['info', 'warn', 'error'].includes(level) ? level : 'info',
    timestamp: new Date().toISOString(),
    requestId: req ? getRequestId(req) : undefined,
    outcome: String(outcome || 'unknown').slice(0, 32),
    userId: userId ? String(userId).slice(0, 64) : req?.user?._id ? String(req.user._id) : undefined,
    ip: req ? sanitizeIp(req.ip || req.socket?.remoteAddress) : undefined,
    method: req?.method ? String(req.method).slice(0, 12) : undefined,
    path: req?.baseUrl || req?.path ? `${req.baseUrl || ''}${req.path || ''}`.slice(0, 150) : undefined,
    statusCode: typeof statusCode === 'number' ? statusCode : undefined,
    reason: reason ? String(reason).slice(0, 160) : undefined,
    meta: sanitizeMeta(meta),
  };

  // Strip undefined fields for compact structured JSON
  const compact = Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined));
  const line = JSON.stringify(compact);

  if (process.env.SECURITY_LOG_SILENT === 'true') {
    return compact;
  }

  if (entry.level === 'error') {
    console.error(line);
  } else if (entry.level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }

  return compact;
};

module.exports = {
  logSecurityEvent,
  sanitizeIp,
};
