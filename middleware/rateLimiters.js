import rateLimit from 'express-rate-limit';

// NOTE: the default store keeps counters in memory, which is fine for one
// server instance. With several instances, switch to a shared store (Redis).
export function createLimiter({ windowMs, max, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    max,
    skipSuccessfulRequests,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        message: 'Too many requests. Please wait a few minutes and try again.',
        code: 'RATE_LIMITED',
      });
    },
  });
}
