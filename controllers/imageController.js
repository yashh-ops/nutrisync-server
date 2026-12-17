import ContentItem from '../models/ContentItem.js';
import Exercise from '../models/Exercise.js';
import Food from '../models/Food.js';
import MealPlanTemplate from '../models/MealPlanTemplate.js';
import Recipe from '../models/Recipe.js';
import WorkoutPlan from '../models/WorkoutPlan.js';
import { TYPE_RULES } from '../config/contentTypes.js';
import { recordAudit } from '../services/auditService.js';
import { checkImageService, deleteImage, uploadImage } from '../services/imageService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

// Which record kinds can carry a picture, who may change it, and which Cloudinary folder it goes in.
// Content: only hero banners use one (see TYPE_RULES).
export const IMAGE_KINDS = Object.freeze({
  food: { model: Food, permission: 'nutrition.update', folder: 'foods', label: 'Food' },
  recipe: { model: Recipe, permission: 'nutrition.update', folder: 'recipes', label: 'Recipe' },
  'meal-plan-template': { model: MealPlanTemplate, permission: 'nutrition.update', folder: 'meal-plan-templates', label: 'MealPlanTemplate' },
  exercise: { model: Exercise, permission: 'workouts.update', folder: 'exercises', label: 'Exercise' },
  'workout-plan': { model: WorkoutPlan, permission: 'workouts.update', folder: 'workout-plans', label: 'WorkoutPlan' },
  content: { model: ContentItem, permission: 'content.update', folder: 'content', label: 'Content' },
});

export function kindOf(req, res, next) {
  const kind = IMAGE_KINDS[req.params.kind];
  if (!kind) return next(new AppError(404, 'Unknown image type.', 'NOT_FOUND'));
  req.imageKind = kind;
  next();
}

async function loadRecord(req) {
  const record = await req.imageKind.model.findById(req.params.id);
  if (!record) throw new AppError(404, 'Item not found.', 'NOT_FOUND');
  if (record.constructor.modelName === 'ContentItem' && !TYPE_RULES[record.type]?.image) {
    throw new AppError(422, 'This kind of content does not use an image.', 'IMAGE_NOT_USED');
  }
  return record;
}

const audit = (req, record, action) =>
  recordAudit({ actor: req.admin, req, action, resourceType: req.imageKind.label, resourceId: record._id, metadata: { name: record.name ?? record.title } });

// { configured, working, reason }: `working` is false when the saved credentials were tried and refused, with the reason.
export const imageStatus = asyncHandler(async (req, res) => sendSuccess(res, await checkImageService()));

// Replace: the new image is uploaded first, then saved, then the old one is removed, so a failure never leaves a record without its picture.
export const putImage = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError(422, 'Choose an image file to upload.', 'IMAGE_MISSING');
  const record = await loadRecord(req);
  const old = record.image?.publicId;
  const stored = await uploadImage(req.file.buffer, { folder: req.imageKind.folder });
  record.image = stored;
  record.updatedBy = req.admin._id;
  try {
    await record.save();
  } catch (error) {
    await deleteImage(stored.publicId); // do not leave an unused picture behind in Cloudinary
    throw error;
  }
  if (old && old !== stored.publicId) await deleteImage(old);
  await audit(req, record, 'image.update');
  sendSuccess(res, { image: record.image.toJSON() }, 'Image saved');
});

export const removeImage = asyncHandler(async (req, res) => {
  const record = await loadRecord(req);
  const old = record.image?.publicId;
  if (!old) return sendSuccess(res, {}, 'There was no image');
  record.image = undefined;
  record.updatedBy = req.admin._id;
  await record.save();
  await deleteImage(old);
  await audit(req, record, 'image.delete');
  sendSuccess(res, {}, 'Image removed');
});
