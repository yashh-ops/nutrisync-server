import User from '../models/User.js';
import { getSetting } from '../services/settingsService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { burnPasswordCheck } from '../utils/password.js';
import { sendSuccess } from '../utils/response.js';
import { clearSession, createSession } from '../utils/tokens.js';

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  if (!(await getSetting('registrationOpen'))) {
    throw new AppError(403, 'New registrations are closed right now.', 'REGISTRATION_CLOSED');
  }

  if (await User.exists({ email })) {
    throw new AppError(409, 'An account with this email already exists.', 'EMAIL_TAKEN');
  }

  const user = await User.create({ name, email, password });
  const csrfToken = createSession(res, 'user', user);
  sendSuccess(res, { user, csrfToken }, 'Account created', 201);
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password');
  const passwordOk = user ? await user.comparePassword(password) : await burnPasswordCheck(password);

  // Same message for unknown email and wrong password (no account enumeration).
  if (!passwordOk) throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');

  if (user.status === 'suspended') {
    throw new AppError(403, 'This account has been suspended.', 'ACCOUNT_SUSPENDED');
  }
  if (user.status !== 'active') {
    throw new AppError(403, 'This account is not active.', 'ACCOUNT_INACTIVE');
  }

  const csrfToken = createSession(res, 'user', user);
  sendSuccess(res, { user, csrfToken }, 'Signed in');
});

export const logout = (req, res) => {
  clearSession(res, 'user');
  sendSuccess(res, {}, 'Signed out');
};

// The frontend calls this on page load to restore the session and get a fresh copy of the CSRF token.
export const me = (req, res) => {
  sendSuccess(res, { user: req.user, csrfToken: req.session.csrfToken });
};

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword))) {
    throw new AppError(401, 'Current password is incorrect.', 'INVALID_CREDENTIALS');
  }
  if (currentPassword === newPassword) {
    throw new AppError(422, 'New password must be different from the current one.', 'PASSWORD_UNCHANGED');
  }

  user.password = newPassword;
  user.tokenVersion += 1; // signs out every other device
  await user.save();

  const csrfToken = createSession(res, 'user', user); // keep this device signed in
  sendSuccess(res, { csrfToken }, 'Password updated. Other devices were signed out.');
});

export const logoutAll = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  clearSession(res, 'user');
  sendSuccess(res, {}, 'Signed out of all devices');
});
