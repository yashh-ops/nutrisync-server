import { z } from 'zod';
import { USER_STATUSES } from '../models/User.js';
import { paginationQuery } from './common.js';

export const adminUserListQuery = z
  .object({ ...paginationQuery, q: z.string().trim().min(1).max(80).optional(), status: z.enum(USER_STATUSES).optional() })
  .strict();

export const setUserStatusBody = z
  .object({ status: z.enum(['active', 'suspended']), reason: z.string().trim().max(200).optional() })
  .strict();

// Deleting someone's account must be confirmed by typing their email, so the wrong account cannot be removed by a slip.
export const deleteUserBody = z.object({ confirmEmail: z.string().trim().toLowerCase().email().max(254), reason: z.string().trim().max(200).optional() }).strict();
