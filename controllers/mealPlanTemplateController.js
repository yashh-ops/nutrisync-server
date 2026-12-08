import MealPlan from '../models/MealPlan.js';
import MealPlanTemplate from '../models/MealPlanTemplate.js';
import { deleteImage } from '../services/imageService.js';
import Recipe from '../models/Recipe.js';
import { recordAudit } from '../services/auditService.js';
import { MAX_PLANS_PER_USER, toPlanResponse } from '../services/mealPlanService.js';
import { RECIPE_POPULATE, toTemplateResponse, toTemplateSummary } from '../services/mealPlanTemplateService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { addDaysKey } from '../utils/dateKeys.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { escapeRegex, slugify } from '../utils/slugify.js';

const toDbItems = (items = []) => items.map(({ day, mealType, recipeId, servings }) => ({ day, mealType, recipe: recipeId, servings }));

async function loadTemplate(id, { publishedOnly = false } = {}) {
  const template = await MealPlanTemplate.findOne({ _id: id, ...(publishedOnly ? { status: 'published' } : {}) }).populate(RECIPE_POPULATE);
  if (!template) throw new AppError(404, 'Meal plan template not found.', 'NOT_FOUND');
  return template;
}

async function assertRecipesExist(items = []) {
  const ids = [...new Set(items.map((i) => String(i.recipeId)))];
  if (ids.length && (await Recipe.countDocuments({ _id: { $in: ids } })) !== ids.length) {
    throw new AppError(422, 'One of the recipes does not exist.', 'RECIPE_NOT_FOUND');
  }
}

const audit = (req, action, template, metadata = {}) =>
  recordAudit({ actor: req.admin, req, action, resourceType: 'MealPlanTemplate', resourceId: template._id, metadata: { name: template.name, ...metadata } });

// ---------- public (signed-out visitors may browse unless public browsing is off) ----------
export const listPublicTemplates = asyncHandler(async (req, res) => {
  const { page, limit, diet } = req.query;
  const filter = { status: 'published' };
  if (diet?.length) filter.dietTags = { $all: diet };
  const [templates, total] = await Promise.all([
    MealPlanTemplate.find(filter).sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).populate(RECIPE_POPULATE),
    MealPlanTemplate.countDocuments(filter),
  ]);
  sendPaginated(res, templates.map(toTemplateSummary), { page, limit, total });
});

export const getPublicTemplate = asyncHandler(async (req, res) => {
  sendSuccess(res, { template: toTemplateResponse(await loadTemplate(req.params.id, { publishedOnly: true })) });
});

// ---------- user: copy a template into their own plan ----------
// Day 1 lands on startDate. Recipes that are no longer published are skipped and counted, so the user is told.
export const copyTemplate = asyncHandler(async (req, res) => {
  const { templateId, startDate, name } = req.body;
  if ((await MealPlan.countDocuments({ user: req.user._id })) >= MAX_PLANS_PER_USER) {
    throw new AppError(422, `You can have up to ${MAX_PLANS_PER_USER} plans. Delete one first.`, 'PLAN_LIMIT');
  }
  const template = await loadTemplate(templateId, { publishedOnly: true });
  const usable = template.items.filter((i) => i.recipe && i.recipe.status === 'published');
  if (usable.length === 0) throw new AppError(422, 'This plan has no available recipes right now.', 'TEMPLATE_EMPTY');

  const plan = await MealPlan.create({
    user: req.user._id,
    name: name ?? template.name,
    startDate,
    items: usable.map((i) => ({ date: addDaysKey(startDate, i.day - 1), mealType: i.mealType, recipe: i.recipe._id, servings: i.servings })),
  });
  await plan.populate({ path: 'items.recipe', populate: { path: 'ingredients.food', select: 'name baseUnit nutrition' } });
  sendSuccess(res, { plan: toPlanResponse(plan), skipped: template.items.length - usable.length }, 'Plan created from template', 201);
});

// ---------- admin ----------
export const listTemplates = asyncHandler(async (req, res) => {
  const { page, limit, q, status } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (q) filter.name = new RegExp(escapeRegex(q), 'i');
  const [templates, total] = await Promise.all([
    MealPlanTemplate.find(filter).sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).populate(RECIPE_POPULATE),
    MealPlanTemplate.countDocuments(filter),
  ]);
  sendPaginated(res, templates.map(toTemplateSummary), { page, limit, total });
});

export const getTemplate = asyncHandler(async (req, res) => {
  const template = await loadTemplate(req.params.id);
  // `editable` has the plain ids the form needs; `template` is the readable, calculated view.
  const editable = template.items.map((i) => ({ day: i.day, mealType: i.mealType, recipeId: String(i.recipe._id), recipeName: i.recipe.name, servings: i.servings }));
  sendSuccess(res, { template: toTemplateResponse(template), editable });
});

export const createTemplate = asyncHandler(async (req, res) => {
  await assertRecipesExist(req.body.items);
  const slug = slugify(req.body.name);
  if (!slug) throw new AppError(422, 'The name must contain letters or numbers.', 'VALIDATION_ERROR');
  if (await MealPlanTemplate.exists({ slug })) throw new AppError(409, 'A template with this name already exists.', 'TEMPLATE_EXISTS');

  const created = await MealPlanTemplate.create({ ...req.body, items: toDbItems(req.body.items), slug, status: 'draft', createdBy: req.admin._id, updatedBy: req.admin._id });
  const template = await loadTemplate(created._id);
  await audit(req, 'mealPlanTemplate.create', template);
  sendSuccess(res, { template: toTemplateResponse(template) }, 'Template created', 201);
});

export const updateTemplate = asyncHandler(async (req, res) => {
  const template = await loadTemplate(req.params.id);
  const { items, name, ...rest } = req.body;
  if (items) {
    await assertRecipesExist(items);
    if (template.status === 'published') {
      // A live template may only use published recipes; unpublish it first to work with drafts.
      const drafts = await Recipe.find({ _id: { $in: items.map((i) => i.recipeId) }, status: { $ne: 'published' } }).select('name');
      if (drafts.length) throw new AppError(422, `Publish these recipes first: ${drafts.map((r) => r.name).join(', ')}`, 'TEMPLATE_RECIPE_UNPUBLISHED');
    }
    template.items = toDbItems(items);
  }
  if (name && name !== template.name) {
    const slug = slugify(name);
    if (!slug) throw new AppError(422, 'The name must contain letters or numbers.', 'VALIDATION_ERROR');
    if (await MealPlanTemplate.exists({ slug, _id: { $ne: template._id } })) throw new AppError(409, 'A template with this name already exists.', 'TEMPLATE_EXISTS');
    template.name = name;
    template.slug = slug;
  }
  for (const [key, value] of Object.entries(rest)) template[key] = value; // keys limited by the strict schema
  template.updatedBy = req.admin._id;
  await template.save();
  const fresh = await loadTemplate(template._id);
  await audit(req, 'mealPlanTemplate.update', fresh, { fields: Object.keys(req.body) });
  sendSuccess(res, { template: toTemplateResponse(fresh) }, 'Template saved');
});

// A template can only go public when it has meals and every recipe in it is published.
export const publishTemplate = asyncHandler(async (req, res) => {
  const template = await loadTemplate(req.params.id);
  if (template.items.length === 0) throw new AppError(422, 'Add at least one meal before publishing.', 'TEMPLATE_EMPTY');
  const unpublished = template.items.filter((i) => i.recipe.status !== 'published').map((i) => i.recipe.name);
  if (unpublished.length > 0) {
    throw new AppError(422, `Publish these recipes first: ${[...new Set(unpublished)].join(', ')}`, 'TEMPLATE_RECIPE_UNPUBLISHED');
  }
  template.status = 'published';
  template.publishedAt = new Date();
  template.updatedBy = req.admin._id;
  await template.save();
  await audit(req, 'mealPlanTemplate.publish', template);
  sendSuccess(res, { template: toTemplateResponse(template) }, 'Template published');
});

export const unpublishTemplate = asyncHandler(async (req, res) => {
  const template = await loadTemplate(req.params.id);
  template.status = 'draft';
  template.updatedBy = req.admin._id;
  await template.save();
  await audit(req, 'mealPlanTemplate.unpublish', template);
  sendSuccess(res, { template: toTemplateResponse(template) }, 'Template unpublished');
});

// Users hold copies, not links, so deleting a template never affects their plans.
export const deleteTemplate = asyncHandler(async (req, res) => {
  const template = await loadTemplate(req.params.id);
  const imageId = template.image?.publicId;
  await template.deleteOne();
  await deleteImage(imageId); // best effort: removes the picture from Cloudinary too
  await audit(req, 'mealPlanTemplate.delete', template);
  sendSuccess(res, {}, 'Template deleted');
});
