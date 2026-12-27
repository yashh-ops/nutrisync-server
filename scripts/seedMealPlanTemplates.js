// Adds the official meal plan templates. Run "npm run seed:recipes" first, because templates are built from recipes.
// Safe to run again: it only ADDS missing templates (matched by slug) and never changes existing ones.
// Saved as published (use --draft for drafts). A template is only published when every recipe in it is published.
import dns from 'node:dns';

// Needed only when the MongoDB Atlas (mongodb+srv) lookup fails on this network (querySrv ECONNREFUSED). Set DNS_FALLBACK=off
// in .env to use the machine's own DNS instead. It does not affect HTTP errors such as 409, or a refused connection to :5000.
if (process.env.DNS_FALLBACK !== 'off') dns.setServers(['8.8.8.8', '8.8.4.4']);

import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import '../config/env.js';
import MealPlanTemplate from '../models/MealPlanTemplate.js';
import Recipe from '../models/Recipe.js';
import { slugify } from '../utils/slugify.js';
import { mealPlanTemplates } from './data/mealPlanTemplates.js';

const asDraft = process.argv.includes('--draft');

async function main() {
  await connectDB();
  const byName = new Map((await Recipe.find({}).select('_id name slug status dietTags')).map((r) => [r.name, r]));

  let added = 0;
  let skipped = 0;
  for (const template of mealPlanTemplates) {
    const slug = slugify(template.name);
    if (await MealPlanTemplate.exists({ slug })) {
      skipped += 1;
      continue;
    }
    const items = [];
    const used = [];
    template.days.forEach((meals, index) => {
      for (const [mealType, entry] of Object.entries(meals)) {
        if (!entry) continue;
        const recipe = byName.get(entry[0]);
        if (!recipe) throw new Error(`Recipe "${entry[0]}" is missing. Run "npm run seed:recipes" first.`);
        items.push({ day: index + 1, mealType, recipe: recipe._id, servings: entry[1] });
        used.push(recipe);
      }
    });
    // A diet tag is kept only if every recipe in the template has it.
    const dietTags = used.map((r) => r.dietTags ?? []).reduce((a, b) => a.filter((t) => b.includes(t)));
    const canPublish = !asDraft && used.every((r) => r.status === 'published');
    await MealPlanTemplate.create({
      name: template.name, slug, description: template.description, dietTags, items,
      status: canPublish ? 'published' : 'draft', publishedAt: canPublish ? new Date() : undefined,
    });
    added += 1;
  }
  console.log(`Meal plan templates added: ${added}, already present: ${skipped}.`);
  console.log('Calories are estimates calculated from the recipes. They are general examples, not personal advice.');
}

try {
  await main();
} catch (error) {
  console.error('Seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
