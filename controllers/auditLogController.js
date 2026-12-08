import AuditLog from '../models/AuditLog.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated } from '../utils/response.js';

export const listAuditLogs = asyncHandler(async (req, res) => {
  const { page, limit, action, adminId } = req.query;
  const filter = {};
  if (action) filter.action = action;
  if (adminId) filter.admin = adminId;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  sendPaginated(res, logs, { page, limit, total });
});
