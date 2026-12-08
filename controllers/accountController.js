import User from '../models/User.js';
import { USER_DATA, deleteAccountAndData } from '../services/accountService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { clearSession } from '../utils/tokens.js';

const EXPORT_CAP = 20000; // per collection, so one request can never be unbounded

// A downloadable JSON copy of the signed-in user's own data (never anyone else's, never the password).
export const exportData = asyncHandler(async (req, res) => {
  const data = {};
  const truncated = [];
  for (const [key, Model] of USER_DATA) {
    const rows = await Model.find({ user: req.user._id }).limit(EXPORT_CAP + 1).lean();
    if (rows.length > EXPORT_CAP) { rows.pop(); truncated.push(key); }
    data[key] = rows.map(({ __v, user, ...rest }) => rest);
  }
  const today = new Date().toISOString().slice(0, 10);
  const file = { format: 'nutrisync-export-v1', exportedAt: new Date().toISOString(), truncatedCollections: truncated, account: { ...req.user.toJSON(), hydrationTargets: req.user.hydrationTargets }, ...data };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="nutrisync-export-${today}.json"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(JSON.stringify(file, null, 2));
});

// Permanent deletion of the account and everything linked to it. Needs the password again.
export const deleteAccount = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.body.password))) throw new AppError(401, 'Password is incorrect.', 'INVALID_CREDENTIALS');

  await deleteAccountAndData(user._id);
  clearSession(res, 'user');
  sendSuccess(res, {}, 'Your account and data were deleted');
});
