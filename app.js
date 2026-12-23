import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { createLimiter } from './middleware/rateLimiters.js';
import routes from './routes/index.js';
import AppError from './utils/AppError.js';

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const STARTED_AT = new Date().toISOString();
// Which commit is running, when the host tells us (Render, Vercel, Railway, Heroku). Lets you confirm a deploy is current.
const COMMIT = (process.env.RENDER_GIT_COMMIT || process.env.VERCEL_GIT_COMMIT_SHA || process.env.RAILWAY_GIT_COMMIT_SHA || process.env.SOURCE_VERSION || '').slice(0, 7) || undefined;
const ONE_HOUR = 60 * 60 * 1000;

// A function (not a ready-made app) so tests can build apps with their own settings.
export function createApp({ rateLimits = {} } = {}) {
  const limits = { ...env.rateLimits, ...rateLimits };
  const app = express();

  // TEMPORARY: with LOG_REQUESTS=true, print the exact path that reaches Express (first middleware, so even blocked requests
  // show). The query string is cut off because links such as password resets carry tokens there. Remove or unset when done.
  if (env.logRequests) {
    app.use((req, res, next) => {
      const [path, query] = req.originalUrl.split('?');
      console.log(`[request] ${req.method} ${path}${query ? '?...' : ''}`);
      next();
    });
  }

  app.set('trust proxy', env.trustProxy);
  app.disable('x-powered-by');
  app.use(helmet());

  // Only our own React apps may call the API from a browser.
  const allowedOrigins = new Set([env.frontendUrl, env.adminUrl]);
  app.use(
    cors({
      origin(origin, callback) {
        // No Origin header = not a browser cross-site request (curl, health checks, same-origin).
        if (!origin || allowedOrigins.has(origin)) return callback(null, true);
        callback(new AppError(403, 'This origin is not allowed.', 'CORS_ORIGIN_DENIED'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    })
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Health check. Answered at /api/health (what the apps use) and at /health (what most hosts probe by default).
  const health = (req, res) => {
    res.json({
      success: true,
      data: { status: 'ok', database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected', startedAt: STARTED_AT, commit: COMMIT },
    });
  };
  app.get('/api/health', health);
  app.get('/health', health);

  // The bare address of the deployed backend. Without this, opening it in a browser (or a host probing "/") hits the 404
  // handler. It also says where the real API lives, since a missing /api prefix is the most common cause of NOT_FOUND.
  app.get('/', (req, res) => {
    res.json({ success: true, data: { service: 'NutriSync API', status: 'ok', apiBase: '/api', health: '/api/health' } });
  });

  // Rate limits: generous for normal use, strict for login and registration.
  app.use('/api', createLimiter({ windowMs: FIFTEEN_MINUTES, max: limits.generalMax }));
  app.use('/api/auth/login', createLimiter({ windowMs: FIFTEEN_MINUTES, max: limits.authMax, skipSuccessfulRequests: true }));
  app.use('/api/admin/auth/login', createLimiter({ windowMs: FIFTEEN_MINUTES, max: limits.authMax, skipSuccessfulRequests: true }));
  // Resource-heavy or sensitive account actions get their own tighter limits.
  app.use('/api/account/export', createLimiter({ windowMs: ONE_HOUR, max: limits.exportMax ?? 5 }));
  app.use('/api/account/delete', createLimiter({ windowMs: FIFTEEN_MINUTES, max: limits.authMax, skipSuccessfulRequests: true }));
  app.use('/api/auth/register', createLimiter({ windowMs: ONE_HOUR, max: limits.registerMax }));

  app.use('/api', routes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

// ---------------------------------------------------------------------------------------------------------------------
// Vercel entry point. Vercel's Express support loads this file (app.js is the first name it looks for) and needs a DEFAULT
// export that is a function or a server; it never runs server.js, and it never calls listen(). Without this export every
// request failed with: Invalid export found in module "/var/task/app.js". The default export must be a function or server.
// On Vercel each request may start a fresh instance, so the database is connected on demand and the connection is reused
// while the instance stays warm. Locally and on hosts that run `npm start`, server.js is used and this is not touched.
// ---------------------------------------------------------------------------------------------------------------------
let appInstance;
let connecting;

async function ensureDatabase() {
  if (mongoose.connection.readyState === 1) return;
  connecting ??= connectDB().finally(() => {
    connecting = undefined;
  });
  await connecting;
}

export default async function handler(req, res) {
  try {
    await ensureDatabase();
  } catch (error) {
    console.error('Database connection failed:', error?.message ?? error);
    return res.status(503).json({ success: false, message: 'The database is not reachable right now. Please try again shortly.', code: 'DATABASE_UNAVAILABLE' });
  }
  appInstance ??= createApp();
  return appInstance(req, res);
}
