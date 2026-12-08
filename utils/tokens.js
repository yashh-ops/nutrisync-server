import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import AppError from './AppError.js';

// Two separate sessions with separate cookies and secrets, so a customer
// session can never be used on an admin route (and vice versa).
const SESSIONS = {
  user: { cookie: 'ns_session', secret: env.jwtSecret, ttlMs: 7 * 24 * 60 * 60 * 1000 },
  admin: { cookie: 'ns_admin_session', secret: env.adminJwtSecret, ttlMs: 8 * 60 * 60 * 1000 },
};

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.cookieSecure,
  sameSite: env.cookieSameSite,
  path: '/',
});

// Signs a JWT, stores it in an HttpOnly cookie, and returns the CSRF token.
// The CSRF token is also inside the JWT; the browser app keeps the copy we
// return in memory and sends it back in the X-CSRF-Token header.
export function createSession(res, kind, subject) {
  const config = SESSIONS[kind];
  const csrf = crypto.randomBytes(24).toString('hex');
  const token = jwt.sign(
    { sub: subject._id.toString(), v: subject.tokenVersion, csrf, kind },
    config.secret,
    { algorithm: 'HS256', expiresIn: Math.floor(config.ttlMs / 1000) }
  );
  res.cookie(config.cookie, token, { ...cookieOptions(), maxAge: config.ttlMs });
  return csrf;
}

export function clearSession(res, kind) {
  res.clearCookie(SESSIONS[kind].cookie, cookieOptions());
}

export function readSession(req, kind) {
  const config = SESSIONS[kind];
  const token = req.cookies?.[config.cookie];
  if (!token) throw new AppError(401, 'Please sign in to continue.', 'TOKEN_MISSING');

  try {
    const payload = jwt.verify(token, config.secret, { algorithms: ['HS256'] });
    if (payload.kind !== kind) throw new Error('Wrong session type');
    return payload;
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError(401, 'Your session has expired. Please sign in again.', 'SESSION_EXPIRED');
    }
    throw new AppError(401, 'Invalid session. Please sign in again.', 'TOKEN_INVALID');
  }
}
