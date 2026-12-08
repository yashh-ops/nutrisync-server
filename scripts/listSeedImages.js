// Writes the list of picture file names the seed data expects, and creates the folders to put them in.
//   npm run seed:images:list
// Works from the seed data files, so it needs no database. Put pictures in backend/seed-images/<folder>/ named exactly
// <slug>.jpg (or .png / .webp), or let "npm run seed:images:download" find them for you. Then run: npm run seed:images
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { slugify } from "../utils/slugify.js";
import { foods } from "./data/foods.js";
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
import { mealPlanTemplates } from "./data/mealPlanTemplates.js";

export const IMAGE_GROUPS = [
  {
    folder: "foods",
    label: "Foods",
    names: [...foods, ...extendedFoods, ...moreFoods].map((x) => x.name),
  },
  {
    folder: "recipes",
    label: "Recipes",
    names: [...recipes, ...extendedRecipes, ...moreRecipes].map((x) => x.name),
  },
  {
    folder: "exercises",
    label: "Exercises",
    names: [...exercises, ...extendedExercises, ...moreExercises].map(
      (x) => x.name,
    ),
  },
  {
    folder: "workout-plans",
    label: "Workout plans",
    names: [...plans, ...extendedPlans, ...morePlans].map((x) => x.name),
  },
  {
    folder: "meal-plan-templates",
    label: "Meal plan templates",
    names: mealPlanTemplates.map((x) => x.name),
  },
  {
    folder: "content",
    label: "Hero banners",
    names: ["hero-landing", "hero-dashboard"],
    literal: true,
  },
];

const root = fileURLToPath(new URL("../seed-images/", import.meta.url));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = ["folder,file_name_without_extension,item"];
  for (const group of IMAGE_GROUPS) {
    mkdirSync(`${root}${group.folder}`, { recursive: true });
    for (const name of group.names)
      rows.push(
        `${group.folder},${group.literal ? name : slugify(name)},"${name.replace(/"/g, '""')}"`,
      );
    console.log(
      `${group.label.padEnd(22)} ${String(group.names.length).padStart(4)} pictures  ->  seed-images/${group.folder}/`,
    );
  }
  writeFileSync(`${root}FILENAMES.csv`, `${rows.join("\n")}\n`);
  writeFileSync(
    `${root}README.txt`,
    [
      "One picture per item, in the matching folder.",
      "The FILE NAME must be the slug in FILENAMES.csv (second column), e.g. foods/roti-whole-wheat-chapati.jpg.",
      "Accepted: .jpg .jpeg .png .webp, up to 10 MB each. Landscape 4:3 works best for foods, recipes, exercises and plans; 16:9 for hero banners.",
      "Hero banners: content/hero-landing.jpg and content/hero-dashboard.jpg.",
      "Then run: npm run seed:images   (add -- --dry-run first to see what would happen)",
      "",
    ].join("\n"),
  );
  console.log("\nWrote seed-images/FILENAMES.csv and seed-images/README.txt");
}
