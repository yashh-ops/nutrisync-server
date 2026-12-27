// Adds sample food categories and foods for development. Safe to run again: it only ADDS what is missing
// and never changes foods that already exist (so admin edits are never overwritten).
//   npm run seed:foods            -> adds foods as published
//   npm run seed:foods -- --draft -> adds foods as drafts
// Adds the original sample list plus the extended list (see data/foodsExtended.js).
import dns from 'node:dns';

// Needed only when the MongoDB Atlas (mongodb+srv) lookup fails on this network (querySrv ECONNREFUSED). Set DNS_FALLBACK=off
// in .env to use the machine's own DNS instead. It does not affect HTTP errors such as 409, or a refused connection to :5000.
if (process.env.DNS_FALLBACK !== 'off') dns.setServers(['8.8.8.8', '8.8.4.4']);

import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import '../config/env.js';
import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import { slugify } from '../utils/slugify.js';
import { SAMPLE_NOTE, categories, foods } from './data/foods.js';
import { EXTENDED_NOTE, extendedFoods } from './data/foodsExtended.js';
import { moreFoods } from './data/foodsMore.js';

const asDraft = process.argv.includes('--draft');

async function main() {
  await connectDB();

  const categoryIds = new Map();
  let categoriesAdded = 0;
  for (const category of categories) {
    const slug = slugify(category.name);
    let doc = await FoodCategory.findOne({ slug });
    if (!doc) {
      doc = await FoodCategory.create({ ...category, slug });
      categoriesAdded += 1;
    }
    categoryIds.set(category.name, doc._id);
  }

  let foodsAdded = 0;
  let foodsSkipped = 0;
  const extended = new Set([...extendedFoods, ...moreFoods]);
  for (const item of [...foods, ...extendedFoods, ...moreFoods]) {
    const slug = slugify(item.name);
    if (await Food.exists({ slug })) {
      foodsSkipped += 1;
      continue;
    }
    // Food.create runs the same validation as the admin panel (macros must be consistent with calories).
    await Food.create({
      ...item,
      slug,
      category: categoryIds.get(item.category),
      dataSource: extended.has(item) ? { kind: 'other', notes: EXTENDED_NOTE } : { kind: 'sample', notes: SAMPLE_NOTE },
      verified: false,
      status: asDraft ? 'draft' : 'published',
      publishedAt: asDraft ? undefined : new Date(),
    });
    foodsAdded += 1;
  }

  console.log(`Categories added: ${categoriesAdded}. Foods added: ${foodsAdded}, already present: ${foodsSkipped}.`);
  console.log('Values are rounded estimates and are NOT verified. Spot-check them against a reliable source before real use.');
}

try {
  await main();
} catch (error) {
  console.error('Seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
