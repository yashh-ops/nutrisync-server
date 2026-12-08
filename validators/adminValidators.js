import { z } from 'zod';
import { PERMISSIONS, ROLES } from '../config/permissions.js';
import { objectId, paginationQuery } from './common.js';

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const name = z.string().trim().min(2).max(80);
const adminPassword = z
  .string()
  .min(12, 'Admin password must be at least 12 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must include a letter')
  .regex(/\d/, 'Password must include a number');

const role = z.enum(Object.values(ROLES));
const permissionList = z
  .array(z.enum([...PERMISSIONS]))
  .max(PERMISSIONS.length)
  .transform((list) => [...new Set(list)]);

const hasFields = (body) => Object.keys(body).length > 0;
const noOverlap = (body) =>
  !(body.grantedPermissions ?? []).some((p) => (body.revokedPermissions ?? []).includes(p));
const overlapMessage = { message: 'A permission cannot be both granted and revoked', path: ['revokedPermissions'] };

export const adminLoginBody = z.object({ email, password: z.string().min(1).max(72) }).strict();
export const adminChangePasswordBody = z
  .object({ currentPassword: z.string().min(1).max(72), newPassword: adminPassword })
  .strict();

export const createAdminBody = z
  .object({
    name,
    email,
    password: adminPassword,
    role,
    grantedPermissions: permissionList.default([]),
    revokedPermissions: permissionList.default([]),
  })
  .strict()
  .refine(noOverlap, overlapMessage);

export const updateAdminBody = z
  .object({ name: name.optional(), email: email.optional() })
  .strict()
  .refine(hasFields, 'Provide at least one field to update');

export const updateAccessBody = z
  .object({
    role: role.optional(),
    grantedPermissions: permissionList.optional(),
    revokedPermissions: permissionList.optional(),
  })
  .strict()
  .refine(hasFields, 'Provide at least one field to update')
  .refine(noOverlap, overlapMessage);

export const statusBody = z.object({ isActive: z.boolean() }).strict();

export const listAdminsQuery = z
  .object({
    ...paginationQuery,
    role: role.optional(),
    isActive: z.enum(['true', 'false']).optional(),
  })
  .strict();

export const auditLogQuery = z
  .object({
    ...paginationQuery,
    action: z.string().trim().max(64).optional(),
    adminId: objectId.optional(),
  })
  .strict();
