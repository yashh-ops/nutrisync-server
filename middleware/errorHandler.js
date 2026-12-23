import { ZodError } from 'zod';
import { env } from '../config/env.js';
import AppError from '../utils/AppError.js';

// Anything no route matched. The response body stays the same; the server log says which path it was, and hints at the
// usual cause when the path does not start with /api (a client whose API base URL is missing "/api").
export function notFound(req, res, next) {
  if (!env.isTest) {
    const path = req.originalUrl.split('?')[0];
    console.warn(`404 ${req.method} ${path}${path.startsWith('/api') ? '' : '  <- no /api prefix: check the VITE_API_URL the frontend was built with, or any proxy that strips /api'}`);
  }
  next(new AppError(404, 'The requested resource was not found', 'NOT_FOUND'));
}

// Every error ends up here and leaves in one consistent JSON shape:
// { success: false, message, code, details? }
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Something went wrong on our side. Please try again later.';
  let details;

  if (err instanceof AppError) {
    ({ statusCode: status, code, message, details } = err);
  } else if (err instanceof ZodError) {
    status = 422;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
  } else if (err?.name === 'ValidationError' && err.errors) {
    status = 422;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err?.name === 'CastError') {
    status = 400;
    code = 'INVALID_VALUE';
    message = `Invalid value for ${err.path}`;
  } else if (err?.code === 11000) {
    status = 409;
    code = 'DUPLICATE_VALUE';
    message = 'A record with this value already exists';
  } else if (err?.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Request body contains invalid JSON';
  } else if (err?.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body is too large';
  }

  if (status >= 500 && !env.isTest) console.error(err);
  // On your own computer (development) the real cause is added to the message so a 500 is never a mystery.
  if (status >= 500 && env.nodeEnv === 'development') message = `${message} [${err?.name ?? 'Error'}: ${err?.message ?? err}]`;

  const body = { success: false, message, code };
  if (details) body.details = details;
  // Stack traces only in local development, never in production.
  if (status >= 500 && env.nodeEnv === 'development') body.stack = err.stack;
  res.status(status).json(body);
}
