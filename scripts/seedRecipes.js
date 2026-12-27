// Adds sample recipes for development. Run "npm run seed:foods" first, because recipes use those foods.
// Safe to run again: it only ADDS missing recipes (matched by slug) and never changes existing ones.
// Adds the original sample recipes plus the extended list (see data/recipesExtended.js).
// Recipes are saved as published sample content (isSample = true). Use --draft to save them as drafts.
import dns from 'node:dns';

// Needed only when the MongoDB Atlas (mongodb+srv) lookup fails on this network (querySrv ECONNREFUSED). Set DNS_FALLBACK=off
// in .env to use the machine's own DNS instead. It does not affect HTTP errors such as 409, or a refused connection to :5000.
if (process.env.DNS_FALLBACK !== 'off') dns.setServers(['8.8.8.8', '8.8.4.4']);

import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import '../config/env.js';
import Food from '../models/Food.js';
import Recipe from '../models/Recipe.js';
import { slugify } from '../utils/slugify.js';
import { recipes } from './data/recipes.js';
import { extendedRecipes } from './data/recipesExtended.js';
import { moreRecipes } from './data/recipesMore.js';
import { worldRecipes } from './data/recipesWorld.js';

const asDraft = process.argv.includes('--draft');

async function main() {
  await connectDB();

  const all = [...recipes, ...extendedRecipes, ...moreRecipes, ...worldRecipes];
  const slugs = [...new Set(all.flatMap((r) => r.ingredients.map((i) => i.food)))];
  const foods = await Food.find({ slug: { $in: slugs } }).select('_id slug dietTags');
  const idBySlug = new Map(foods.map((f) => [f.slug, f._id]));
  const foodTags = new Map(foods.map((f) => [f.slug, f.dietTags ?? []]));
  const tagsInCommon = (lists) => (lists.length ? lists.reduce((a, b) => a.filter((t) => b.includes(t))) : []);
  const missing = slugs.filter((slug) => !idBySlug.has(slug));
  if (missing.length > 0) {
    throw new Error(`These foods are missing: ${missing.join(', ')}. Run "npm run seed:foods" first.`);
  }

  let added = 0;
  let skipped = 0;
  const extended = new Set([...extendedRecipes, ...moreRecipes, ...worldRecipes]);
  for (const item of all) {
    const slug = slugify(item.name);
    if (await Recipe.exists({ slug })) {
      skipped += 1;
      continue;
    }
    // Extended recipes get a diet tag only when every ingredient food has it.
    const dietTags = extended.has(item) ? tagsInCommon(item.ingredients.map((i) => foodTags.get(i.food))) : item.dietTags;
    await Recipe.create({
      ...item,
      dietTags,
      slug,
      ingredients: item.ingredients.map((i) => ({ food: idBySlug.get(i.food), quantity: i.quantity, note: i.note })),
      isSample: true,
      status: asDraft ? 'draft' : 'published',
      publishedAt: asDraft ? undefined : new Date(),
    });
    added += 1;
  }
  console.log(`Recipes added: ${added}, already present: ${skipped}.`);
  console.log('These are SAMPLE recipes built on unverified sample foods. Replace with reviewed content before real use.');
}

try {
  await main();
} catch (error) {
  console.error('Seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
