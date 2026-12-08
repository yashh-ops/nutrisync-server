import crypto from 'node:crypto';
import { getEffectivePermissions } from '../services/permissionService.js';
import Admin from '../models/Admin.js';
import { getSetting } from '../services/settingsService.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { readSession } from '../utils/tokens.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// CSRF defence: any request that changes data must send the X-CSRF-Token
// header matching the value stored inside the signed session token. A
// malicious site can make the browser send our cookie, but cannot read this value.
function checkCsrf(req, payload) {
  if (SAFE_METHODS.has(req.method)) return;
  const sent = Buffer.from(req.get('x-csrf-token') || '');
  const expected = Buffer.from(payload.csrf);
  if (sent.length !== expected.length || !crypto.timingSafeEqual(sent, expected)) {
    throw new AppError(403, 'Invalid or missing CSRF token.', 'CSRF_INVALID');
  }
}

const sessionInvalid = () =>
  new AppError(401, 'Your session is no longer valid. Please sign in again.', 'SESSION_INVALID');

export const requireUser = asyncHandler(async (req, res, next) => {
  const payload = readSession(req, 'user');
  checkCsrf(req, payload);

  const user = await User.findById(payload.sub);
  if (!user || user.tokenVersion !== payload.v) throw sessionInvalid();
  if (user.status !== 'active') {
    throw new AppError(403, 'This account is not active.', 'ACCOUNT_INACTIVE');
  }

  req.user = user;
  req.session = { csrfToken: payload.csrf };
  next();
});

// Permissions are recalculated from the database on EVERY request, so changes
// made by a Super Admin apply immediately, not at next login.
export const requireAdmin = asyncHandler(async (req, res, next) => {
  const payload = readSession(req, 'admin');
  checkCsrf(req, payload);

  const admin = await Admin.findById(payload.sub);
  if (!admin || admin.tokenVersion !== payload.v) throw sessionInvalid();
  if (!admin.isActive) {
    throw new AppError(403, 'This administrator account is deactivated.', 'ACCOUNT_INACTIVE');
  }

  req.admin = admin;
  req.permissions = getEffectivePermissions(admin);
  req.session = { csrfToken: payload.csrf };
  next();
});

// Use after requireAdmin. The admin must hold ALL listed permissions.
export const requirePermission =
  (...needed) =>
  (req, res, next) => {
    if (!req.admin) return next(new AppError(401, 'Please sign in to continue.', 'TOKEN_MISSING'));
    const missing = needed.filter((p) => !req.permissions.includes(p));
    if (missing.length > 0) {
      return next(new AppError(403, 'You do not have permission to do this.', 'PERMISSION_DENIED'));
    }
    next();
  };

// For the public browse routes (foods, recipes, exercises, workout plans). Open to everyone unless an admin has
// switched public browsing off, in which case a signed-in customer is required.
export const publicContentGate = asyncHandler(async (req, res, next) => {
  if (await getSetting('publicContentBrowsing')) return next();
  return requireUser(req, res, next);
});
