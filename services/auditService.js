import AuditLog from '../models/AuditLog.js';

// Records one admin action. Callers must keep `metadata` free of secrets.
export async function recordAudit({ actor, req, action, resourceType, resourceId, metadata }) {
  await AuditLog.create({
    admin: actor._id,
    adminEmail: actor.email,
    action,
    resourceType,
    resourceId: resourceId ? String(resourceId) : undefined,
    metadata,
    ip: req?.ip,
  });
}
