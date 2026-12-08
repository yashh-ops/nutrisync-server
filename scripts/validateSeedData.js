// Checks every seed data file WITHOUT a database: nutrition rules, duplicate names, recipe ingredient references,
// exercise and plan rules, meal plan template references, and content rules. Run: npm run seed:check
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);
import {
  MEAL_TYPES,
  MUSCLE_GROUPS,
  EQUIPMENT,
  DIFFICULTIES,
  EXERCISE_CATEGORIES,
  MEASUREMENT_TYPES,
  WORKOUT_GOALS,
} from "../config/userOptions.js";
import { CONTENT_TYPES } from "../config/contentTypes.js";
import { nutritionProblems } from "../services/foodRules.js";
import { prescriptionProblems } from "../services/exerciseService.js";
import { slugify } from "../utils/slugify.js";
import { isSafeLink } from "../utils/safeLink.js";
import { categories, foods } from "./data/foods.js";
import { extendedFoods } from "./data/foodsExtended.js";
import { moreFoods } from "./data/foodsMore.js";
import { recipes } from "./data/recipes.js";
import { extendedRecipes } from "./data/recipesExtended.js";
import { moreRecipes } from "./data/recipesMore.js";
import { exercises } from "./data/exercises.js";
import { extendedExercises } from "./data/exercisesExtended.js";
import { moreExercises } from "./data/exercisesMore.js";
import { plans } from "./data/workoutPlans.js";
import { extendedPlans } from "./data/workoutPlansExtended.js";
import { morePlans } from "./data/workoutPlansMore.js";
import { imageQueries } from "./data/imageQueries.js";
import { mealPlanTemplates } from "./data/mealPlanTemplates.js";
import { siteContent } from "./data/siteContent.js";

const problems = [];
const bad = (where, message) => problems.push(`${where}: ${message}`);
const unique = (label, names) => {
  const seen = new Set();
  for (const name of names) {
    const slug = slugify(name);
    if (seen.has(slug)) bad(label, `duplicate name "${name}"`);
    seen.add(slug);
  }
};

const allFoods = [...foods, ...extendedFoods, ...moreFoods];
unique(
  "foods",
  allFoods.map((f) => f.name),
);
const categoryNames = new Set(categories.map((c) => c.name));
const foodBySlug = new Map(allFoods.map((f) => [slugify(f.name), f]));
for (const f of allFoods) {
  if (!categoryNames.has(f.category))
    bad(`food ${f.name}`, `unknown category "${f.category}"`);
  for (const message of nutritionProblems(f.nutrition))
    bad(`food ${f.name}`, message);
  if (f.servings.some((s) => !(s.amount > 0)))
    bad(`food ${f.name}`, "a serving amount must be above 0");
}

const allRecipes = [...recipes, ...extendedRecipes, ...moreRecipes];
unique(
  "recipes",
  allRecipes.map((r) => r.name),
);
const recipeByName = new Map(allRecipes.map((r) => [r.name, r]));
const perServing = (r) =>
  r.ingredients.reduce(
    (sum, i) =>
      sum +
      ((foodBySlug.get(i.food)?.nutrition.calories ?? 0) * i.quantity) / 100,
    0,
  ) / r.servings;
for (const r of allRecipes) {
  if (!Number.isInteger(r.servings) || r.servings < 1)
    bad(`recipe ${r.name}`, "servings must be a whole number");
  if (r.mealTypes.some((m) => !MEAL_TYPES.includes(m)))
    bad(`recipe ${r.name}`, "unknown meal type");
  if (r.ingredients.length > 40 || r.steps.length > 30)
    bad(`recipe ${r.name}`, "too many ingredients or steps");
  for (const i of r.ingredients) {
    if (!foodBySlug.has(i.food))
      bad(`recipe ${r.name}`, `unknown food "${i.food}"`);
    if (!(i.quantity >= 0.1))
      bad(`recipe ${r.name}`, `quantity for ${i.food} is too small`);
  }
  const kcal = perServing(r);
  if (kcal < 100 || kcal > 900)
    bad(`recipe ${r.name}`, `${Math.round(kcal)} kcal per serving looks wrong`);
}

const allExercises = [...exercises, ...extendedExercises, ...moreExercises];
unique(
  "exercises",
  allExercises.map((e) => e.name),
);
const exerciseBySlug = new Map(allExercises.map((e) => [slugify(e.name), e]));
for (const e of allExercises) {
  if (
    !EXERCISE_CATEGORIES.includes(e.category) ||
    !DIFFICULTIES.includes(e.difficulty) ||
    !MEASUREMENT_TYPES.includes(e.measurementType)
  )
    bad(
      `exercise ${e.name}`,
      "unknown category, difficulty or measurement type",
    );
  if (
    e.muscleGroups.length > 5 ||
    e.muscleGroups.some((m) => !MUSCLE_GROUPS.includes(m))
  )
    bad(`exercise ${e.name}`, "bad muscle groups");
  if (e.equipment.length > 4 || e.equipment.some((m) => !EQUIPMENT.includes(m)))
    bad(`exercise ${e.name}`, "bad equipment");
  if (
    e.instructions.length < 1 ||
    e.instructions.length > 15 ||
    e.instructions.some((s) => s.length > 400)
  )
    bad(`exercise ${e.name}`, "bad instructions");
}

const allPlans = [...plans, ...extendedPlans, ...morePlans];
unique(
  "workout plans",
  allPlans.map((p) => p.name),
);
for (const p of allPlans) {
  if (!WORKOUT_GOALS.includes(p.goal) || !DIFFICULTIES.includes(p.difficulty))
    bad(`plan ${p.name}`, "unknown goal or difficulty");
  for (const d of p.days) {
    if (d.exercises.length < 1 || d.exercises.length > 20)
      bad(`plan ${p.name} / ${d.name}`, "use 1 to 20 exercises");
    for (const entry of d.exercises) {
      const ex = exerciseBySlug.get(entry.exercise);
      if (!ex) {
        bad(
          `plan ${p.name} / ${d.name}`,
          `unknown exercise "${entry.exercise}"`,
        );
        continue;
      }
      for (const message of prescriptionProblems(ex.measurementType, entry))
        bad(`plan ${p.name} / ${d.name} / ${entry.exercise}`, message);
    }
  }
}

unique(
  "meal plan templates",
  mealPlanTemplates.map((t) => t.name),
);
for (const t of mealPlanTemplates) {
  if (t.days.length !== 7) bad(`template ${t.name}`, "needs exactly 7 days");
  t.days.forEach((meals, index) => {
    for (const [meal, entry] of Object.entries(meals)) {
      if (!entry) continue;
      const recipe = recipeByName.get(entry[0]);
      if (!recipe) {
        bad(
          `template ${t.name} day ${index + 1}`,
          `unknown recipe "${entry[0]}"`,
        );
        continue;
      }
      if (!MEAL_TYPES.includes(meal))
        bad(`template ${t.name}`, `unknown meal "${meal}"`);
      else if (!recipe.mealTypes.includes(meal))
        bad(
          `template ${t.name} day ${index + 1}`,
          `"${entry[0]}" is not a ${meal} recipe`,
        );
      if (!(entry[1] >= 0.25 && entry[1] <= 50))
        bad(
          `template ${t.name} day ${index + 1}`,
          "servings must be 0.25 to 50",
        );
    }
  });
}

// Every curated photo search must point at a real seed item.
const slugsBy = {
  foods: new Set(allFoods.map((f) => slugify(f.name))),
  recipes: new Set(allRecipes.map((r) => slugify(r.name))),
  exercises: new Set(allExercises.map((e) => slugify(e.name))),
  "workout-plans": new Set(allPlans.map((p) => slugify(p.name))),
};
for (const key of Object.keys(imageQueries)) {
  const [folder, slug] = key.split("/");
  if (!slugsBy[folder]?.has(slug))
    bad(`imageQueries ${key}`, "no seed item has this slug");
}

const NO_MARKUP = /[<>]/;
const seoSlots = new Set();
for (const c of siteContent) {
  const where = `content ${c.type} "${c.title}"`;
  if (!CONTENT_TYPES.includes(c.type)) bad(where, "unknown type");
  if (NO_MARKUP.test(`${c.title}${c.body}`))
    bad(where, "markup is not allowed");
  if (c.linkUrl && !isSafeLink(c.linkUrl)) bad(where, "unsafe link");
  if (c.type === "hero" && (c.title.length > 80 || c.body.length > 300))
    bad(where, "hero title max 80, body max 300");
  if (c.type === "seo") {
    if (seoSlots.has(c.slot)) bad(where, "two SEO entries for one page");
    seoSlots.add(c.slot);
    if (c.title.length > 70 || c.body.length > 160)
      bad(where, "SEO title max 70, description max 160");
  }
}

if (problems.length > 0) {
  console.error(`${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `Seed data OK: ${allFoods.length} foods, ${allRecipes.length} recipes, ${allExercises.length} exercises, ${allPlans.length} workout plans, ${mealPlanTemplates.length} meal plan templates, ${siteContent.length} content items.`,
);
