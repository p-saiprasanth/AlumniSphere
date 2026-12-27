const mongoose = require('mongoose');

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Strict 24-hex ObjectId validation (rejects 12-char arbitrary strings that mongoose accepts).
 */
const isValidObjectId = (value) => {
  if (typeof value !== 'string') return false;
  return OBJECT_ID_REGEX.test(value) && mongoose.Types.ObjectId.isValid(value);
};

/**
 * Escapes all regular-expression metacharacters to prevent regex injection and ReDoS.
 */
const escapeRegex = (str) => {
  if (typeof str !== 'string') return '';
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/**
 * Recursively detects MongoDB query operator keys (starting with "$") or dotted keys / prototype pollution keys.
 */
const hasMongoOperator = (value, depth = 0) => {
  if (depth > 10) return true; // Guard against deeply nested payload DoS
  if (value === null || typeof value !== 'object') return false;

  if (Array.isArray(value)) {
    return value.some((item) => hasMongoOperator(item, depth + 1));
  }

  for (const key of Object.keys(value)) {
    if (
      key.startsWith('$') ||
      key.includes('.') ||
      key.includes('\0') ||
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype'
    ) {
      return true;
    }
    if (hasMongoOperator(value[key], depth + 1)) {
      return true;
    }
  }
  return false;
};

/**
 * Express middleware that rejects requests containing MongoDB operators in query, params, or body.
 */
const { logSecurityEvent } = require('./securityLogger');

const rejectMongoOperators = (req, res, next) => {
  if (hasMongoOperator(req.query)) {
    logSecurityEvent({ event: 'NOSQL_OPERATOR_REJECTED', level: 'warn', outcome: 'denied', req, statusCode: 400, reason: 'Operator in query' });
    return res.status(400).json({ message: 'Invalid query parameters' });
  }
  if (hasMongoOperator(req.params)) {
    logSecurityEvent({ event: 'NOSQL_OPERATOR_REJECTED', level: 'warn', outcome: 'denied', req, statusCode: 400, reason: 'Operator in params' });
    return res.status(400).json({ message: 'Invalid route parameters' });
  }
  if (hasMongoOperator(req.body)) {
    return res.status(400).json({ message: 'Invalid request payload' });
  }
  return next();
};

/**
 * Validates that a value is a plain string and optionally trims / bounds its length.
 * Returns { ok: true, value } or { ok: false, error }.
 */
const parseString = (value, { fieldName = 'field', maxLength = 200, allowEmpty = true } = {}) => {
  if (value === undefined || value === null) {
    return allowEmpty
      ? { ok: true, value: '' }
      : { ok: false, error: `${fieldName} is required` };
  }
  if (typeof value !== 'string') {
    return { ok: false, error: `${fieldName} must be a string` };
  }
  if (value.includes('\0')) {
    return { ok: false, error: `${fieldName} contains invalid characters` };
  }
  const trimmed = value.trim();
  if (!allowEmpty && trimmed.length === 0) {
    return { ok: false, error: `${fieldName} cannot be empty` };
  }
  if (trimmed.length > maxLength) {
    return { ok: false, error: `${fieldName} must be at most ${maxLength} characters` };
  }
  return { ok: true, value: trimmed };
};

/**
 * Strictly parses comma-separated string list (e.g., skills query filter).
 */
const parseStringList = (value, { fieldName = 'skills', maxItems = 20, maxItemLength = 50 } = {}) => {
  if (value === undefined || value === null || value === '') {
    return { ok: true, value: [] };
  }
  if (typeof value !== 'string') {
    return { ok: false, error: `${fieldName} must be a comma-separated string` };
  }
  const items = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (items.length > maxItems) {
    return { ok: false, error: `${fieldName} cannot contain more than ${maxItems} items` };
  }
  for (const item of items) {
    if (item.length > maxItemLength || item.includes('\0')) {
      return { ok: false, error: `Invalid item in ${fieldName}` };
    }
  }
  return { ok: true, value: items };
};

/**
 * Strictly validates enum query parameter.
 */
const parseEnum = (value, allowedValues, { fieldName = 'field', allowEmpty = true } = {}) => {
  if (value === undefined || value === null || value === '') {
    return allowEmpty
      ? { ok: true, value: '' }
      : { ok: false, error: `${fieldName} is required` };
  }
  if (typeof value !== 'string') {
    return { ok: false, error: `${fieldName} must be a string` };
  }
  const trimmed = value.trim();
  if (!allowedValues.includes(trimmed)) {
    return { ok: false, error: `Invalid ${fieldName}. Allowed values: ${allowedValues.join(', ')}` };
  }
  return { ok: true, value: trimmed };
};

/**
 * Strictly parses and bounds pagination query parameters.
 */
const parsePagination = (query, { defaultLimit = 12, maxLimit = 50 } = {}) => {
  let page = 1;
  let limit = defaultLimit;

  if (query.page !== undefined && query.page !== '') {
    if (typeof query.page !== 'string' || !/^\d+$/.test(query.page)) {
      return { ok: false, error: 'page must be a positive integer' };
    }
    page = Number.parseInt(query.page, 10);
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000) {
      return { ok: false, error: 'page must be between 1 and 10000' };
    }
  }

  if (query.limit !== undefined && query.limit !== '') {
    if (typeof query.limit !== 'string' || !/^\d+$/.test(query.limit)) {
      return { ok: false, error: 'limit must be a positive integer' };
    }
    limit = Number.parseInt(query.limit, 10);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > maxLimit) {
      return { ok: false, error: `limit must be between 1 and ${maxLimit}` };
    }
  }

  return { ok: true, page, limit, skip: (page - 1) * limit };
};

const isValidEmail = (email) => {
  return typeof email === 'string' && email.length <= 254 && EMAIL_REGEX.test(email.trim());
};

/**
 * Validates external URLs (e.g., profile avatars) allowing only http/https (https only in production).
 */
const isSafeHttpUrl = (value) => {
  if (value === '') return true;
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const parsed = new URL(value.trim());
    if (process.env.NODE_ENV === 'production') {
      return parsed.protocol === 'https:';
    }
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

module.exports = {
  isValidObjectId,
  escapeRegex,
  hasMongoOperator,
  rejectMongoOperators,
  parseString,
  parseStringList,
  parseEnum,
  parsePagination,
  isValidEmail,
  isSafeHttpUrl,
};
