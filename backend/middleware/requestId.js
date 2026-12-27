const crypto = require('crypto');

const SAFE_REQUEST_ID = /^[a-zA-Z0-9._-]{8,64}$/;

const requestIdMiddleware = (req, res, next) => {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming.trim())
      ? incoming.trim()
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
};

module.exports = { requestIdMiddleware };
