const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isValidObjectId } = require('../utils/validation');
const { logSecurityEvent } = require('../utils/securityLogger');

const protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || !isValidObjectId(String(decoded.id || ''))) {
      logSecurityEvent({ event: 'AUTH_TOKEN_INVALID', level: 'warn', outcome: 'denied', req, statusCode: 401, reason: 'Invalid token payload' });
      return res.status(401).json({ message: 'Not authorized, invalid token' });
    }
    if (decoded.typ && decoded.typ !== 'access') {
      logSecurityEvent({ event: 'AUTH_TOKEN_INVALID', level: 'warn', outcome: 'denied', req, statusCode: 401, reason: 'Unexpected token type' });
      return res.status(401).json({ message: 'Not authorized, invalid token' });
    }

    req.user = await User.findById(decoded.id).select('-password');
    if (!req.user) {
      return res.status(401).json({ message: 'Not authorized, user not found' });
    }
    if (req.user.suspended === true) {
      logSecurityEvent({
        event: 'AUTH_ACCOUNT_SUSPENDED',
        level: 'warn',
        outcome: 'denied',
        req,
        userId: req.user._id,
        statusCode: 403,
        reason: 'Suspended account attempted access',
      });
      return res.status(403).json({ message: 'Your account has been suspended.' });
    }

    // Check tokenVersion so logout-all and password changes immediately revoke access tokens
    const tokenVer = decoded.ver !== undefined ? Number(decoded.ver) : 0;
    const userVer = req.user.tokenVersion !== undefined ? Number(req.user.tokenVersion) : 0;
    if (!Number.isInteger(tokenVer) || tokenVer !== userVer) {
      logSecurityEvent({
        event: 'AUTH_TOKEN_REVOKED',
        level: 'warn',
        outcome: 'denied',
        req,
        userId: req.user._id,
        statusCode: 401,
        reason: 'Token version invalidated',
      });
      return res.status(401).json({ message: 'Session expired. Please sign in again.' });
    }

    return next();
  } catch {
    logSecurityEvent({ event: 'AUTH_TOKEN_INVALID', level: 'warn', outcome: 'denied', req, statusCode: 401, reason: 'JWT verification failed' });
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

module.exports = { protect };
