import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import { recordAudit } from '../services/auditService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { slugify } from '../utils/slugify.js';

async function loadCategory(id) {
  const category = await FoodCategory.findById(id);
  if (!category) throw new AppError(404, 'Category not found.', 'NOT_FOUND');
  return category;
}

const audit = (req, action, category, metadata = {}) =>
  recordAudit({ actor: req.admin, req, action, resourceType: 'FoodCategory', resourceId: category._id, metadata: { name: category.name, ...metadata } });

export const listCategories = asyncHandler(async (req, res) => {
  const [categories, counts] = await Promise.all([
    FoodCategory.find().sort({ sortOrder: 1, name: 1 }),
    Food.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]), // all foods, drafts included
  ]);
  const countById = new Map(counts.map((c) => [String(c._id), c.count]));
  sendSuccess(res, categories.map((c) => ({ ...c.toJSON(), foodCount: countById.get(String(c._id)) ?? 0 })));
});

export const createCategory = asyncHandler(async (req, res) => {
  const slug = slugify(req.body.name);
  if (!slug) throw new AppError(422, 'The name must contain letters or numbers.', 'VALIDATION_ERROR');
  if (await FoodCategory.exists({ $or: [{ slug }, { name: req.body.name }] })) {
    throw new AppError(409, 'A category with this name already exists.', 'CATEGORY_EXISTS');
  }
  const category = await FoodCategory.create({ ...req.body, slug });
  await audit(req, 'food_category.create', category);
  sendSuccess(res, { category: category.toJSON() }, 'Category created', 201);
});

// The slug stays the same on rename so existing links keep working.
export const updateCategory = asyncHandler(async (req, res) => {
  const category = await loadCategory(req.params.id);
  if (req.body.name && req.body.name !== category.name && (await FoodCategory.exists({ name: req.body.name }))) {
    throw new AppError(409, 'A category with this name already exists.', 'CATEGORY_EXISTS');
  }
  Object.assign(category, req.body);
  await category.save();
  await audit(req, 'food_category.update', category, { fields: Object.keys(req.body) });
  sendSuccess(res, { category: category.toJSON() }, 'Category updated');
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const category = await loadCategory(req.params.id);
  if (await Food.exists({ category: category._id })) {
    throw new AppError(409, 'This category still has foods. Move or delete them first.', 'CATEGORY_IN_USE');
  }
  await category.deleteOne();
  await audit(req, 'food_category.delete', category);
  sendSuccess(res, {}, 'Category deleted');
});
