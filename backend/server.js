require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const http = require('http');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const connectDB = require('./config/db');
const { validateEnv, isProductionEnv } = require('./config/env');
const { createCorsOptions } = require('./config/cors');
const { rejectMongoOperators } = require('./utils/validation');
const { requestIdMiddleware } = require('./middleware/requestId');
const { logSecurityEvent } = require('./utils/securityLogger');
const { initSentry, captureException } = require('./services/sentry');
const { initSocket } = require('./socket');

// Fail fast if required environment variables are missing or insecure
validateEnv({ exitOnError: true });
initSentry();

const createApp = () => {
  const app = express();
  const isProd = isProductionEnv();
  const corsOptions = createCorsOptions();

  // Respect reverse proxy headers (Render/Railway) in production for accurate client IPs
  if (isProd) {
    app.set('trust proxy', 1);
  }

  // Disable X-Powered-By header
  app.disable('x-powered-by');

  // Attach sanitized correlation Request ID to every response
  app.use(requestIdMiddleware);

  // Security headers via Helmet
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
        },
      },
      hsts: isProd
        ? {
            maxAge: 31536000,
            includeSubDomains: true,
            preload: true,
          }
        : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      noSniff: true,
      frameguard: { action: 'deny' },
    })
  );

  // Consistent CORS rules
  app.use(cors(corsOptions));

  // Strict request body size caps (unsafe inline base64 uploads are rejected)
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));

  // Reject MongoDB operators / prototype-pollution keys across query, params, and body
  app.use(rejectMongoOperators);

  // General API rate limiter
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: Number(process.env.API_RATE_LIMIT_MAX) > 0 ? Number(process.env.API_RATE_LIMIT_MAX) : 200,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/health',
    handler: (req, res, _next, options) => {
      logSecurityEvent({
        event: 'API_RATE_LIMITED',
        level: 'warn',
        outcome: 'rate_limited',
        req,
        statusCode: options.statusCode || 429,
        reason: 'Global API rate limit reached',
      });
      res.status(options.statusCode || 429).json({ message: 'Too many requests from this IP, please try again later.' });
    },
  });
  app.use('/api', apiLimiter);

  // API Routes
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/users', require('./routes/users'));
  app.use('/api/connections', require('./routes/connections'));
  app.use('/api/mentorship', require('./routes/mentorship'));
  app.use('/api/messages', require('./routes/messages'));
  app.use('/api/opportunities', require('./routes/opportunities'));
  app.use('/api/notifications', require('./routes/notifications'));
  app.use('/api/uploads', require('./routes/uploads'));

  // Root and Health Check (never expose secrets or nodeEnv)
  const startTime = Date.now();
  const getHealthStatus = () => {
    const dbConnected = mongoose.connection.readyState === 1;
    return {
      status: dbConnected ? 'ok' : 'degraded',
      service: 'AlumniSphere API',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
      dbStatus: dbConnected ? 'connected' : 'disconnected',
    };
  };

  app.get('/api/health', (req, res) => {
    const health = getHealthStatus();
    res.status(health.dbStatus === 'connected' ? 200 : 503).json(health);
  });
  app.get('/', (req, res) => {
    const health = getHealthStatus();
    res.status(health.dbStatus === 'connected' ? 200 : 503).json(health);
  });

  // 404 Handler
  app.use((req, res) => {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  // Global Error Handler (never leak stack traces or internal errors in production)
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ message: 'Request payload too large' });
    }
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ message: 'Invalid JSON payload' });
    }

    const status = err.status || 500;
    if (status >= 500) {
      captureException(err, { requestId: req.requestId, event: 'UNHANDLED_SERVER_ERROR' });
      console.error('Unhandled Server Error:', isProd ? err.message : (err.stack || err.message));
    }

    return res.status(status).json({
      message: status >= 500 && isProd ? 'Something went wrong on the server' : (err.message || 'Server error'),
    });
  });

  return { app, corsOptions };
};

if (require.main === module) {
  const { app, corsOptions } = createApp();
  const server = http.createServer(app);

  // Use identical CORS rules for Socket.IO and restrict buffer size
  const io = new Server(server, {
    cors: corsOptions,
    maxHttpBufferSize: 100 * 1024, // 100KB max packet size
  });

  connectDB();
  initSocket(io);

  const PORT = Number(process.env.PORT) || 5000;
  server.listen(PORT, () => {
    console.log(`🚀 AlumniSphere API running on port ${PORT}`);
  });

  // Graceful shutdown for rolling deployments (Render/Railway/Docker)
  const shutdown = (signal) => {
    console.log(`🛑 Received ${signal}, shutting down gracefully...`);
    io.close(() => {
      server.close(async () => {
        try {
          await mongoose.connection.close();
          console.log('✅ MongoDB connection closed');
        } catch (err) {
          console.error('❌ Error closing MongoDB connection:', err.message);
        }
        process.exit(0);
      });
    });

    // Force exit if shutdown hangs past 10 seconds
    setTimeout(() => {
      console.error('❌ Forced shutdown after timeout');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = { createApp };
