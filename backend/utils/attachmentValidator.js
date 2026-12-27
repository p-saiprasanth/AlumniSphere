const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB strict ceiling

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const FORBIDDEN_MIME_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'text/xml',
  'application/xml',
  'application/x-msdownload',
  'application/x-sh',
]);

const FORBIDDEN_EXTENSIONS = /\.(html?|xhtml|svg|xml|js|mjs|cjs|jsx|ts|tsx|php|py|rb|sh|bat|cmd|exe|dll|msi|scr|vbs|ps1)$/i;

/**
 * Computes the actual decoded byte length of a base64 payload (never trusts client fileSize).
 */
const getBase64DecodedByteLength = (base64Payload) => {
  const cleaned = base64Payload.replace(/\s+/g, '');
  return Buffer.byteLength(cleaned, 'base64');
};

/**
 * Validates message attachment metadata and rejects unsafe content.
 *
 * Security policy:
 * - Rejects javascript:, vbscript:, file:, data:, HTML, SVG, and executable attachments.
 * - Validates MIME type against a strict allowlist.
 * - Measures actual decoded byte length if a data URL is inspected (never trusts client fileSize).
 * - Until secure cloud object storage (e.g., S3/Cloudinary/R2) is configured, ALL inline/untrusted
 *   attachments are rejected rather than persisted in MongoDB.
 */
const validateAttachment = (attachment) => {
  if (attachment === undefined || attachment === null) {
    return { valid: true, value: undefined };
  }

  if (typeof attachment !== 'object' || Array.isArray(attachment)) {
    return { valid: false, error: 'Invalid attachment payload' };
  }

  const { url, fileName, fileType } = attachment;

  if (!url || typeof url !== 'string') {
    return { valid: false, error: 'Attachment URL is invalid or missing' };
  }

  const trimmedUrl = url.trim();
  const lowerUrl = trimmedUrl.toLowerCase();

  // Reject dangerous URI schemes explicitly
  if (
    lowerUrl.startsWith('javascript:') ||
    lowerUrl.startsWith('vbscript:') ||
    lowerUrl.startsWith('file:') ||
    lowerUrl.startsWith('blob:')
  ) {
    return { valid: false, error: 'Unsafe attachment URL scheme is not allowed' };
  }

  // Validate fileName if supplied
  if (fileName !== undefined && fileName !== null) {
    if (typeof fileName !== 'string' || fileName.length > 255 || fileName.includes('\0')) {
      return { valid: false, error: 'Invalid attachment file name' };
    }
    if (FORBIDDEN_EXTENSIONS.test(fileName.trim())) {
      return { valid: false, error: 'HTML, SVG, script, and executable file types are not allowed' };
    }
  }

  // Validate declared MIME type if supplied
  const normalizedMime = typeof fileType === 'string' ? fileType.split(';')[0].trim().toLowerCase() : '';
  if (normalizedMime && FORBIDDEN_MIME_TYPES.has(normalizedMime)) {
    return { valid: false, error: `Attachment type "${normalizedMime}" is not allowed` };
  }
  if (normalizedMime && !ALLOWED_MIME_TYPES.has(normalizedMime)) {
    return { valid: false, error: `Unsupported attachment MIME type "${normalizedMime}"` };
  }

  // Inspect data URLs strictly (never trust client-supplied fileSize)
  if (lowerUrl.startsWith('data:')) {
    const match = /^data:([^;,]+)?(?:;charset=[^;,]+)?(;base64)?,([\s\S]*)$/i.exec(trimmedUrl);
    if (!match) {
      return { valid: false, error: 'Malformed data URL attachment rejected' };
    }

    const embeddedMime = (match[1] || '').trim().toLowerCase();
    const isBase64 = Boolean(match[2]);
    const payload = match[3] || '';

    if (FORBIDDEN_MIME_TYPES.has(embeddedMime)) {
      return { valid: false, error: `Inline "${embeddedMime}" attachments are forbidden` };
    }
    if (!embeddedMime || !ALLOWED_MIME_TYPES.has(embeddedMime)) {
      return { valid: false, error: `Unsupported inline attachment type "${embeddedMime || 'unknown'}"` };
    }

    let actualByteSize;
    if (isBase64) {
      actualByteSize = getBase64DecodedByteLength(payload);
    } else {
      try {
        actualByteSize = Buffer.byteLength(decodeURIComponent(payload), 'utf8');
      } catch {
        return { valid: false, error: 'Malformed data URL encoding rejected' };
      }
    }

    if (actualByteSize > MAX_ATTACHMENT_BYTES) {
      return { valid: false, error: `Attachment exceeds maximum allowed size of ${MAX_ATTACHMENT_BYTES / (1024 * 1024)}MB` };
    }

    // Do not persist inline/base64 data URLs inside MongoDB documents
    return {
      valid: false,
      error: 'Direct inline/data URL attachments are disabled until secure cloud file storage is configured',
    };
  }

  // Reject arbitrary external URLs while secure cloud storage is not configured
  return {
    valid: false,
    error: 'File attachments are temporarily disabled until secure cloud file storage is configured',
  };
};

module.exports = {
  validateAttachment,
  getBase64DecodedByteLength,
  ALLOWED_MIME_TYPES,
  FORBIDDEN_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
};
