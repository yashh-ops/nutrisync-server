import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { createLimiter } from "./middleware/rateLimiters.js";
import routes from "./routes/index.js";
import AppError from "./utils/AppError.js";

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;

let dbPromise = null;
async function ensureDbConnected() {
  if (mongoose.connection.readyState === 1) return;
  if (!env.mongoUri) return;
  if (!dbPromise) {
    dbPromise = mongoose.connect(env.mongoUri).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  await dbPromise;
}

// A function (not a ready-made app) so tests can build apps with their own settings.
export function createApp({ rateLimits = {} } = {}) {
  const limits = { ...env.rateLimits, ...rateLimits };
  const app = express();

  app.set("trust proxy", env.trustProxy);
  app.disable("x-powered-by");
  app.use(helmet());

  // Only our own React apps may call the API from a browser.
  const allowedOrigins = new Set(
    [env.frontendUrl, env.adminUrl].filter(Boolean),
  );
  app.use(
    cors({
      origin(origin, callback) {
        // No Origin header = not a browser cross-site request (curl, health checks, same-origin).
        if (!origin || allowedOrigins.has(origin)) return callback(null, true);
        callback(
          new AppError(
            403,
            "This origin is not allowed.",
            "CORS_ORIGIN_DENIED",
          ),
        );
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "X-CSRF-Token"],
    }),
  );

  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  // Ensure DB connection is ready on serverless cold starts before API routes run.
  app.use("/api", async (req, res, next) => {
    try {
      await ensureDbConnected();
      next();
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/health", (req, res) => {
    res.json({
      success: true,
      data: {
        status: "ok",
        database:
          mongoose.connection.readyState === 1 ? "connected" : "disconnected",
      },
    });
  });

  // Rate limits: generous for normal use, strict for login and registration.
  app.use(
    "/api",
    createLimiter({ windowMs: FIFTEEN_MINUTES, max: limits.generalMax }),
  );
  app.use(
    "/api/auth/login",
    createLimiter({
      windowMs: FIFTEEN_MINUTES,
      max: limits.authMax,
      skipSuccessfulRequests: true,
    }),
  );
  app.use(
    "/api/admin/auth/login",
    createLimiter({
      windowMs: FIFTEEN_MINUTES,
      max: limits.authMax,
      skipSuccessfulRequests: true,
    }),
  );
  // Resource-heavy or sensitive account actions get their own tighter limits.
  app.use(
    "/api/account/export",
    createLimiter({ windowMs: ONE_HOUR, max: limits.exportMax ?? 5 }),
  );
  app.use(
    "/api/account/delete",
    createLimiter({
      windowMs: FIFTEEN_MINUTES,
      max: limits.authMax,
      skipSuccessfulRequests: true,
    }),
  );
  app.use(
    "/api/auth/register",
    createLimiter({ windowMs: ONE_HOUR, max: limits.registerMax }),
  );

  app.use("/api", routes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

const app = createApp();
export default app;
