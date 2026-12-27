const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const {
  register,
  login,
  refresh,
  logout,
  logoutAll,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  getMe,
  changePassword,
} = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { verifyCsrf } = require('../middleware/csrf');
const { requireTurnstile } = require('../services/turnstile');
const { logSecurityEvent } = require('../utils/securityLogger');

const makeRateLimitHandler = (eventName, message) => (req, res, _next, options) => {
  logSecurityEvent({
    event: eventName,
    level: 'warn',
    outcome: 'rate_limited',
    req,
    statusCode: options.statusCode || 429,
    reason: 'Rate limit threshold reached',
  });
  res.status(options.statusCode || 429).json({ message });
};

const authLimitMax = Number(process.env.AUTH_RATE_LIMIT_MAX) > 0 ? Number(process.env.AUTH_RATE_LIMIT_MAX) : 10;

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: authLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  handler: makeRateLimitHandler(
    'AUTH_RATE_LIMITED',
    'Too many authentication attempts from this IP, please try again after 15 minutes.'
  ),
});

const recoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: makeRateLimitHandler(
    'AUTH_RECOVERY_RATE_LIMITED',
    'Too many recovery requests from this IP, please try again after 15 minutes.'
  ),
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.REFRESH_RATE_LIMIT_MAX) > 0 ? Number(process.env.REFRESH_RATE_LIMIT_MAX) : 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: makeRateLimitHandler(
    'AUTH_REFRESH_RATE_LIMITED',
    'Too many session refresh attempts, please try again shortly.'
  ),
});

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: authLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  handler: makeRateLimitHandler(
    'AUTH_PASSWORD_RATE_LIMITED',
    'Too many password change attempts, please try again later.'
  ),
});

router.post('/register', authLimiter, requireTurnstile({ action: 'register' }), register);
router.post('/login', authLimiter, requireTurnstile({ action: 'login' }), login);
router.post('/refresh', refreshLimiter, verifyCsrf, refresh);
router.post('/logout', verifyCsrf, logout);
router.post('/logout-all', verifyCsrf, protect, logoutAll);
router.post('/verify-email', recoveryLimiter, verifyEmail);
router.post('/resend-verification', recoveryLimiter, requireTurnstile({ action: 'resend_verification' }), resendVerification);
router.post('/forgot-password', recoveryLimiter, requireTurnstile({ action: 'forgot_password' }), forgotPassword);
router.post('/reset-password', recoveryLimiter, resetPassword);
router.get('/me', protect, getMe);
router.put('/change-password', protect, passwordLimiter, changePassword);

module.exports = router;
