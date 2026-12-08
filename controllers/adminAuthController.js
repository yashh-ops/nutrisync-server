import Admin from '../models/Admin.js';
import { recordAudit } from '../services/auditService.js';
import { toAdminResponse } from '../services/permissionService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { burnPasswordCheck } from '../utils/password.js';
import { sendSuccess } from '../utils/response.js';
import { clearSession, createSession } from '../utils/tokens.js';

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const admin = await Admin.findOne({ email }).select('+password');
  const passwordOk = admin ? await admin.comparePassword(password) : await burnPasswordCheck(password);
  if (!passwordOk) throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');

  if (!admin.isActive) {
    throw new AppError(403, 'This administrator account is deactivated.', 'ACCOUNT_INACTIVE');
  }

  await Admin.updateOne({ _id: admin._id }, { lastLoginAt: new Date() });
  const csrfToken = createSession(res, 'admin', admin);
  await recordAudit({ actor: admin, req, action: 'admin.login', resourceType: 'Admin', resourceId: admin._id });

  sendSuccess(res, { admin: toAdminResponse(admin), csrfToken }, 'Signed in');
});

export const logout = (req, res) => {
  clearSession(res, 'admin');
  sendSuccess(res, {}, 'Signed out');
};

export const me = (req, res) => {
  sendSuccess(res, { admin: toAdminResponse(req.admin), csrfToken: req.session.csrfToken });
};

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const admin = await Admin.findById(req.admin._id).select('+password');
  if (!(await admin.comparePassword(currentPassword))) {
    throw new AppError(401, 'Current password is incorrect.', 'INVALID_CREDENTIALS');
  }
  if (currentPassword === newPassword) {
    throw new AppError(422, 'New password must be different from the current one.', 'PASSWORD_UNCHANGED');
  }

  admin.password = newPassword;
  admin.tokenVersion += 1;
  await admin.save();

  const csrfToken = createSession(res, 'admin', admin);
  await recordAudit({ actor: admin, req, action: 'admin.password_change', resourceType: 'Admin', resourceId: admin._id });
  sendSuccess(res, { csrfToken }, 'Password updated. Other sessions were signed out.');
});
