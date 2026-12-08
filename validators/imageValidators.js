import { z } from 'zod';
import { objectId } from './common.js';

export const imageParams = z.object({ kind: z.string().max(30), id: objectId }).strict();
