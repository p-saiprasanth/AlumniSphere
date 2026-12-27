const crypto = require('crypto');
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const REQUIRED_R2_VARS = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
];

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
const SIGNED_URL_TTL_SECONDS = 300; // 5 minutes

// Strictly allow safe binary formats only (SVG, HTML, scripts, executables are ALWAYS blocked)
const ALLOWED_AVATAR_TYPES = {
  'image/jpeg': { ext: 'jpg', check: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': {
    ext: 'png',
    check: (b) =>
      b.length >= 8 &&
      b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
      b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a,
  },
  'image/webp': {
    ext: 'webp',
    check: (b) =>
      b.length >= 12 &&
      b.subarray(0, 4).toString('ascii') === 'RIFF' &&
      b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
};

const ALLOWED_ATTACHMENT_TYPES = {
  ...ALLOWED_AVATAR_TYPES,
  'application/pdf': {
    ext: 'pdf',
    check: (b) => b.length >= 5 && b.subarray(0, 5).toString('ascii') === '%PDF-',
  },
};

let r2Client = null;

const getR2Config = () => {
  const missing = REQUIRED_R2_VARS.filter((name) => {
    const val = process.env[name];
    return typeof val !== 'string' || val.trim().length === 0;
  });

  if (missing.length > 0) {
    return { configured: false, missing };
  }

  return {
    configured: true,
    accountId: process.env.R2_ACCOUNT_ID.trim(),
    accessKeyId: process.env.R2_ACCESS_KEY_ID.trim(),
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY.trim(),
    bucket: process.env.R2_BUCKET_NAME.trim(),
  };
};

const getR2Client = () => {
  const cfg = getR2Config();
  if (!cfg.configured) return null;
  if (!r2Client) {
    r2Client = new S3Client({
      region: 'auto',
      endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
  }
  return { client: r2Client, bucket: cfg.bucket };
};

const getR2Status = () => {
  const cfg = getR2Config();
  return {
    configured: cfg.configured,
    provider: 'cloudflare-r2',
    missingEnvCount: cfg.configured ? 0 : cfg.missing.length,
    attachmentsEnabled: cfg.configured,
    malwareScanning: false, // Explicit disclosure: no AV scanner wired
  };
};

const validateBinaryUpload = ({ buffer, mimeType, purpose = 'attachment' }) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { ok: false, error: 'File content is empty or invalid.' };
  }

  const maxBytes = purpose === 'avatar' ? MAX_AVATAR_BYTES : MAX_ATTACHMENT_BYTES;
  if (buffer.length > maxBytes) {
    return { ok: false, error: `File exceeds maximum allowed size (${Math.floor(maxBytes / (1024 * 1024))} MB).` };
  }

  const normalizedMime = typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : '';
  const allowMap = purpose === 'avatar' ? ALLOWED_AVATAR_TYPES : ALLOWED_ATTACHMENT_TYPES;
  const spec = allowMap[normalizedMime];

  if (!spec) {
    return { ok: false, error: 'Unsupported or unsafe file type.' };
  }

  if (!spec.check(buffer)) {
    return { ok: false, error: 'File signature does not match declared MIME type.' };
  }

  return { ok: true, ext: spec.ext, mimeType: normalizedMime, size: buffer.length };
};

const buildObjectKey = ({ purpose, ownerId, ext }) => {
  const safePurpose = purpose === 'avatar' ? 'avatars' : 'attachments';
  const safeOwner = String(ownerId || '').replace(/[^a-fA-F0-9]/g, '');
  if (safeOwner.length !== 24) {
    throw new Error('Invalid owner identifier for storage key');
  }
  const safeExt = String(ext || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const randomId = crypto.randomBytes(16).toString('hex');
  return `${safePurpose}/${safeOwner}/${randomId}.${safeExt}`;
};

const isSafeObjectKey = (key) => {
  if (typeof key !== 'string') return false;
  if (key.includes('..') || key.includes('\\') || key.startsWith('/') || key.includes('\0')) {
    return false;
  }
  return /^(avatars|attachments)\/[a-fA-F0-9]{24}\/[a-fA-F0-9]{32}\.(jpg|png|webp|pdf)$/.test(key);
};

const uploadPrivateObject = async ({ buffer, mimeType, purpose, ownerId }) => {
  const r2 = getR2Client();
  if (!r2) {
    const err = new Error('Cloud storage is not configured.');
    err.status = 503;
    throw err;
  }

  const validation = validateBinaryUpload({ buffer, mimeType, purpose });
  if (!validation.ok) {
    const err = new Error(validation.error);
    err.status = 400;
    throw err;
  }

  const key = buildObjectKey({ purpose, ownerId, ext: validation.ext });

  await r2.client.send(
    new PutObjectCommand({
      Bucket: r2.bucket,
      Key: key,
      Body: buffer,
      ContentType: validation.mimeType,
      ContentDisposition: 'attachment',
      CacheControl: 'private, max-age=3600',
    })
  );

  return {
    key,
    mimeType: validation.mimeType,
    size: validation.size,
  };
};

const getAuthorizedDownloadUrl = async ({ key, expiresInSeconds = SIGNED_URL_TTL_SECONDS }) => {
  const r2 = getR2Client();
  if (!r2) {
    const err = new Error('Cloud storage is not configured.');
    err.status = 503;
    throw err;
  }
  if (!isSafeObjectKey(key)) {
    const err = new Error('Invalid object key.');
    err.status = 400;
    throw err;
  }
  const safeTtl = Math.max(30, Math.min(Number(expiresInSeconds) || SIGNED_URL_TTL_SECONDS, 600));
  return getSignedUrl(
    r2.client,
    new GetObjectCommand({
      Bucket: r2.bucket,
      Key: key,
    }),
    { expiresIn: safeTtl }
  );
};

const deletePrivateObject = async ({ key }) => {
  const r2 = getR2Client();
  if (!r2) return { deleted: false, reason: 'not_configured' };
  if (!isSafeObjectKey(key)) return { deleted: false, reason: 'invalid_key' };
  await r2.client.send(
    new DeleteObjectCommand({
      Bucket: r2.bucket,
      Key: key,
    })
  );
  return { deleted: true };
};

module.exports = {
  MAX_AVATAR_BYTES,
  MAX_ATTACHMENT_BYTES,
  SIGNED_URL_TTL_SECONDS,
  getR2Status,
  validateBinaryUpload,
  buildObjectKey,
  isSafeObjectKey,
  uploadPrivateObject,
  getAuthorizedDownloadUrl,
  deletePrivateObject,
};
