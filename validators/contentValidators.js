import { z } from 'zod';
import { CONTENT_TYPES, TYPE_RULES } from '../config/contentTypes.js';
import { isSafeLink } from '../utils/safeLink.js';
import { paginationQuery } from './common.js';

export { isSafeLink };

// Text only: no angle brackets (so no HTML/script), no control characters.
const NO_MARKUP = /^[^<>\u0000-\u0008\u000B\u000C\u000E-\u001F]*$/;
const text = (max) => z.string().trim().max(max, `Use at most ${max} characters`).regex(NO_MARKUP, 'Use plain text only (no < or >)');
const optionalDate = z.union([z.null(), z.coerce.date()]).optional();

export const contentFields = z.object({
  type: z.enum(CONTENT_TYPES),
  title: text(200).min(1, 'Required'),
  body: text(1500).optional().default(''),
  linkUrl: z.string().trim().max(500).optional().default(''),
  linkLabel: text(40).optional().default(''),
  slot: z.string().trim().max(30).optional().default(''),
  sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
  startsAt: optionalDate,
  endsAt: optionalDate,
}).strict();

// Applies the per-type rules; returns Zod issues through ctx.
export function checkTypeRules(value, ctx) {
  const rules = TYPE_RULES[value.type];
  const add = (path, message) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
  if (value.title.length > rules.title.max) add('title', `Use at most ${rules.title.max} characters`);
  if (!rules.body) {
    if (value.body) add('body', 'This type has no text body');
  } else {
    if (value.body.length > rules.body.max) add('body', `Use at most ${rules.body.max} characters`);
    if (rules.body.required && !value.body) add('body', 'Required');
  }
  const hasLink = Boolean(value.linkUrl);
  if (rules.link === 'none' && (hasLink || value.linkLabel)) add('linkUrl', 'This type has no link');
  if (rules.link === 'required' && !hasLink) add('linkUrl', 'Required');
  if (hasLink && !isSafeLink(value.linkUrl)) add('linkUrl', 'Use a path like /foods or a full https:// address');
  if (rules.link !== 'none' && rules.link !== 'required' && hasLink !== Boolean(value.linkLabel)) add(hasLink ? 'linkLabel' : 'linkUrl', 'Give both a link and its label, or neither');
  if (rules.slots) {
    if (!rules.slots.includes(value.slot)) add('slot', `Choose one of: ${rules.slots.join(', ')}`);
  } else if (value.slot) add('slot', 'This type has no placement');
  if (!rules.schedule && (value.startsAt || value.endsAt)) add('startsAt', 'This type cannot be scheduled');
  if (value.startsAt && value.endsAt && value.endsAt <= value.startsAt) add('endsAt', 'The end must be after the start');
}

export const createContentBody = contentFields.superRefine(checkTypeRules);
// Updates send the whole item again (type cannot change), so the same rules apply.
export const updateContentBody = contentFields.omit({ type: true }).strict();

export const adminContentListQuery = z.object({
  ...paginationQuery,
  type: z.enum(CONTENT_TYPES).optional(),
  status: z.enum(['draft', 'published']).optional(),
}).strict();
