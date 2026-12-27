const WEAK_SECRET_PATTERNS = new Set([
  'your_jwt_secret_key_change_in_production',
  'replace_with_a_64_char_random_hex_secret',
  'alumnisphere_super_secret_jwt_key_prod_2024',
  'alumnisphere_jwt_secret_dev_key_2024',
  'secret',
  'jwt_secret',
  'changeme',
  'password',
  'password123',
]);

const MIN_JWT_SECRET_LENGTH = 32;

const isProductionEnv = () => process.env.NODE_ENV === 'production';

/**
 * Validates required environment variables before server boot.
 * Never prints secret values in error messages or logs.
 */
const validateEnv = ({ exitOnError = true } = {}) => {
  const errors = [];
  const isProd = isProductionEnv();

  // Validate MONGO_URI
  const mongoUri = typeof process.env.MONGO_URI === 'string' ? process.env.MONGO_URI.trim() : '';
  if (!mongoUri) {
    errors.push('MONGO_URI is required and is not set.');
  } else if (!/^mongodb(\+srv)?:\/\//i.test(mongoUri)) {
    errors.push('MONGO_URI must start with mongodb:// or mongodb+srv://.');
  }

  // Validate JWT_SECRET
  const jwtSecret = typeof process.env.JWT_SECRET === 'string' ? process.env.JWT_SECRET.trim() : '';
  if (!jwtSecret) {
    errors.push('JWT_SECRET is required and is not set.');
  } else if (jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
    errors.push(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long.`);
  } else if (WEAK_SECRET_PATTERNS.has(jwtSecret.toLowerCase())) {
    errors.push('JWT_SECRET uses a known placeholder or weak value. Generate a cryptographically random secret.');
  }

  // Validate PORT if provided
  if (process.env.PORT !== undefined && process.env.PORT !== '') {
    const port = Number(process.env.PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      errors.push('PORT must be an integer between 1 and 65535.');
    }
  }

  // Production-specific CORS validation
  if (isProd) {
    const rawCors = typeof process.env.CORS_ORIGIN === 'string' ? process.env.CORS_ORIGIN.trim() : '';
    if (!rawCors) {
      errors.push('CORS_ORIGIN must be explicitly set in production (comma-separated allowed frontend URLs).');
    } else {
      const origins = rawCors
        .split(',')
        .map((o) => o.trim().replace(/\/+$/, ''))
        .filter(Boolean);

      if (origins.length === 0) {
        errors.push('CORS_ORIGIN must contain at least one valid origin URL in production.');
      }

      for (const origin of origins) {
        if (origin === '*') {
          errors.push('CORS_ORIGIN cannot contain wildcard "*" in production.');
          continue;
        }
        try {
          const parsed = new URL(origin);
          if (parsed.protocol !== 'https:') {
            errors.push(`Production CORS_ORIGIN entries must use https:// (invalid entry: ${parsed.protocol}//${parsed.host}).`);
          }
          if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '::1') {
            errors.push('Production CORS_ORIGIN cannot allow localhost/loopback origins.');
          }
        } catch {
          errors.push('CORS_ORIGIN contains a malformed URL.');
        }
      }
    }
  }

  if (errors.length > 0) {
    const errorMessage = `Environment validation failed:\n${errors.map((e) => `  - ${e}`).join('\n')}`;
    if (exitOnError) {
      console.error(`❌ ${errorMessage}`);
      process.exit(1);
    }
    return { valid: false, errors };
  }

  return { valid: true, errors: [] };
};

module.exports = {
  validateEnv,
  isProductionEnv,
  MIN_JWT_SECRET_LENGTH,
};
