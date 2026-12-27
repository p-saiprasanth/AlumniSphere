const express = require('express');
const router = express.Router();
const { rateLimit } = require('express-rate-limit');
const { protect } = require('../middleware/auth');
const Message = require('../models/Message');
const {
  MAX_AVATAR_BYTES,
  MAX_ATTACHMENT_BYTES,
  getR2Status,
  uploadPrivateObject,
  getAuthorizedDownloadUrl,
  deletePrivateObject,
  isSafeObjectKey,
} = require('../services/r2Storage');
const { logSecurityEvent } = require('../utils/securityLogger');

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many upload requests. Please try again later.' },
});

router.get('/status', protect, (req, res) => {
  return res.json(getR2Status());
});

router.post(
  '/avatar',
  protect,
  uploadLimiter,
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: MAX_AVATAR_BYTES }),
  async (req, res) => {
    try {
      const mimeType = req.headers['content-type'];
      const result = await uploadPrivateObject({
        buffer: req.body,
        mimeType,
        purpose: 'avatar',
        ownerId: req.user._id,
      });
      logSecurityEvent({ event: 'UPLOAD_SUCCESS', level: 'info', outcome: 'success', req, statusCode: 201, meta: { purpose: 'avatar' } });
      return res.status(201).json(result);
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message || 'Upload failed' });
    }
  }
);

router.post(
  '/attachment',
  protect,
  uploadLimiter,
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], limit: MAX_ATTACHMENT_BYTES }),
  async (req, res) => {
    try {
      const mimeType = req.headers['content-type'];
      const result = await uploadPrivateObject({
        buffer: req.body,
        mimeType,
        purpose: 'attachment',
        ownerId: req.user._id,
      });
      logSecurityEvent({ event: 'UPLOAD_SUCCESS', level: 'info', outcome: 'success', req, statusCode: 201, meta: { purpose: 'attachment' } });
      return res.status(201).json(result);
    } catch (err) {
      return res.status(err.status || 500).json({ message: err.message || 'Upload failed' });
    }
  }
);

router.get('/signed-url', protect, async (req, res) => {
  try {
    const key = typeof req.query.key === 'string' ? req.query.key.trim() : '';
    if (!isSafeObjectKey(key)) {
      return res.status(400).json({ message: 'Invalid storage key.' });
    }

    // Resource-level authorization: owner, admin, or verified conversation participant for chat attachments
    const parts = key.split('/');
    const purpose = parts[0];
    const ownerId = parts[1];
    let authorized = String(req.user._id) === ownerId || req.user.role === 'admin';

    if (!authorized && purpose === 'attachments') {
      const hasSharedMessage = await Message.exists({
        'attachment.url': key,
        $or: [{ sender: req.user._id }, { receiver: req.user._id }],
      });
      authorized = Boolean(hasSharedMessage);
    }

    if (!authorized) {
      logSecurityEvent({ event: 'AUTHZ_DENIED', level: 'warn', outcome: 'denied', req, statusCode: 403, reason: 'Unauthorized R2 object access' });
      return res.status(403).json({ message: 'Forbidden: you do not have access to this file.' });
    }

    const url = await getAuthorizedDownloadUrl({ key });
    return res.json({ url, expiresInSeconds: 300 });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message || 'Failed to generate download URL' });
  }
});

router.delete('/', protect, async (req, res) => {
  try {
    const key = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
    if (!isSafeObjectKey(key)) {
      return res.status(400).json({ message: 'Invalid storage key.' });
    }

    const parts = key.split('/');
    const ownerId = parts[1];
    if (String(req.user._id) !== ownerId && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: you do not have permission to delete this file.' });
    }

    const result = await deletePrivateObject({ key });
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message || 'Failed to delete file' });
  }
});

module.exports = router;
