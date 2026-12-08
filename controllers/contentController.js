import ContentItem from '../models/ContentItem.js';
import { recordAudit } from '../services/auditService.js';
import { getPublicContent } from '../services/contentService.js';
import { deleteImage } from '../services/imageService.js';
import { TYPE_RULES } from '../config/contentTypes.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { checkTypeRules } from '../validators/contentValidators.js';

const audit = (req, action, item, metadata = {}) =>
  recordAudit({ actor: req.admin, req, action, resourceType: 'Content', resourceId: item._id, metadata: { type: item.type, title: item.title, ...metadata } });

async function load(id) {
  const item = await ContentItem.findById(id);
  if (!item) throw new AppError(404, 'Content not found.', 'NOT_FOUND');
  return item;
}

const clean = (body) => ({
  ...body,
  startsAt: body.startsAt ?? undefined,
  endsAt: body.endsAt ?? undefined,
});

// SEO text and heroes are one per placement.
async function assertSeoSlotFree(type, slot, exceptId) {
  if (!TYPE_RULES[type]?.uniqueSlot) return;
  const taken = await ContentItem.exists({ type, slot, ...(exceptId ? { _id: { $ne: exceptId } } : {}) });
  if (taken) {
    throw type === 'hero'
      ? new AppError(409, 'There is already a hero banner for this place. Edit that one instead.', 'HERO_EXISTS')
      : new AppError(409, 'This page already has SEO text. Edit that entry instead.', 'SEO_EXISTS');
  }
}

export const publicContent = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'public, max-age=30');
  sendSuccess(res, await getPublicContent());
});

export const listContent = asyncHandler(async (req, res) => {
  const { page, limit, type, status } = req.query;
  const filter = {};
  if (type) filter.type = type;
  if (status) filter.status = status;
  const [items, total] = await Promise.all([
    ContentItem.find(filter).sort({ type: 1, sortOrder: 1, createdAt: 1, _id: 1 }).skip((page - 1) * limit).limit(limit),
    ContentItem.countDocuments(filter),
  ]);
  sendPaginated(res, items.map((i) => i.toJSON()), { page, limit, total });
});

export const getContent = asyncHandler(async (req, res) => sendSuccess(res, { item: (await load(req.params.id)).toJSON() }));

export const createContent = asyncHandler(async (req, res) => {
  await assertSeoSlotFree(req.body.type, req.body.slot);
  const item = await ContentItem.create({ ...clean(req.body), status: 'draft', createdBy: req.admin._id, updatedBy: req.admin._id });
  await audit(req, 'content.create', item);
  sendSuccess(res, { item: item.toJSON() }, 'Content created', 201);
});

export const updateContent = asyncHandler(async (req, res) => {
  const item = await load(req.params.id);
  // Re-run the per-type rules with the type this item already has.
  const merged = { type: item.type, ...req.body };
  const issues = [];
  checkTypeRules(merged, { addIssue: (issue) => issues.push({ field: issue.path[0], message: issue.message }) });
  if (issues.length) throw new AppError(422, 'Please fix the highlighted fields.', 'VALIDATION_ERROR', issues);
  await assertSeoSlotFree(item.type, req.body.slot, item._id);

  const before = { title: item.title, status: item.status };
  item.set({ ...clean(req.body), updatedBy: req.admin._id });
  if (req.body.startsAt === null) item.startsAt = undefined;
  if (req.body.endsAt === null) item.endsAt = undefined;
  await item.save();
  await audit(req, 'content.update', item, { previousTitle: before.title, status: item.status });
  sendSuccess(res, { item: item.toJSON() }, 'Content saved');
});

export const deleteContent = asyncHandler(async (req, res) => {
  const item = await load(req.params.id);
  if (item.status === 'published' && !req.permissions.includes('content.publish')) {
    throw new AppError(403, 'Removing live content needs the publish permission. Unpublish it first or ask an admin who can.', 'FORBIDDEN');
  }
  const imageId = item.image?.publicId;
  await item.deleteOne();
  await deleteImage(imageId);
  await audit(req, 'content.delete', item);
  sendSuccess(res, {}, 'Content deleted');
});

const setStatus = (status, action) => asyncHandler(async (req, res) => {
  const item = await load(req.params.id);
  if (item.status !== status) {
    item.status = status;
    item.updatedBy = req.admin._id;
    await item.save();
    await audit(req, action, item);
  }
  sendSuccess(res, { item: item.toJSON() }, status === 'published' ? 'Published' : 'Unpublished');
});

export const publishContent = setStatus('published', 'content.publish');
export const unpublishContent = setStatus('draft', 'content.unpublish');
