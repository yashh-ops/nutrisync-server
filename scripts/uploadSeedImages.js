// Uploads the pictures in backend/seed-images/ to Cloudinary and attaches each to its item by file name (= slug).
//   npm run seed:images -- --dry-run     show what would happen, change nothing
//   npm run seed:images                  upload and attach (items that already have a picture are skipped)
//   npm run seed:images -- --replace     also replace pictures that are already set
//   npm run seed:images -- --only=foods,recipes
//   npm run seed:images -- --dir=../frontend/public/images   read the pictures from another folder (the website's local pictures)
//   npm run seed:images:local            same as the line above: moves the website's local pictures to Cloudinary in one go
// Needs CLOUDINARY_* in .env and the seeded items in the database. Safe to run again: each picture has a fixed
// Cloudinary id, so a second run updates it instead of making a duplicate.
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import ContentItem from "../models/ContentItem.js";
import Exercise from "../models/Exercise.js";
import Food from "../models/Food.js";
import MealPlanTemplate from "../models/MealPlanTemplate.js";
import Recipe from "../models/Recipe.js";
import WorkoutPlan from "../models/WorkoutPlan.js";
import {
  detectImageType,
  imagesConfigured,
  uploadImage,
} from "../services/imageService.js";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const replace = args.includes("--replace");
const onlyArg = args.find((a) => a.startsWith("--only="));
const only = onlyArg
  ? onlyArg
      .slice(7)
      .split(",")
      .map((s) => s.trim())
  : null;

const dirArg = args.find((a) => a.startsWith("--dir="));
const root = dirArg
  ? `${resolve(process.cwd(), dirArg.slice(6))}/`
  : fileURLToPath(new URL("../seed-images/", import.meta.url));
const MAX_BYTES = 10 * 1024 * 1024;
const EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

const GROUPS = [
  { folder: "foods", model: Food, find: (slug) => ({ slug }) },
  { folder: "recipes", model: Recipe, find: (slug) => ({ slug }) },
  { folder: "exercises", model: Exercise, find: (slug) => ({ slug }) },
  { folder: "workout-plans", model: WorkoutPlan, find: (slug) => ({ slug }) },
  {
    folder: "meal-plan-templates",
    model: MealPlanTemplate,
    find: (slug) => ({ slug }),
  },
  {
    folder: "content",
    model: ContentItem,
    find: (slug) => ({ type: "hero", slot: slug.replace(/^hero-/, "") }),
  },
];

async function main() {
  if (!existsSync(root))
    throw new Error(
      `${root} does not exist. Run "npm run seed:images:list" first, or pass --dir=<folder>.`,
    );
  if (!dryRun && !imagesConfigured())
    throw new Error(
      "Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in backend/.env first.",
    );
  await connectDB();

  const totals = { uploaded: 0, skipped: 0, noMatch: [], bad: [] };
  for (const group of GROUPS) {
    if (only && !only.includes(group.folder)) continue;
    const dir = `${root}${group.folder}`;
    if (!existsSync(dir)) continue;
    const files = readdirSync(dir).filter((f) =>
      EXTENSIONS.has(extname(f).toLowerCase()),
    );
    console.log(`\n== ${group.folder}: ${files.length} file(s) ==`);
    for (const file of files) {
      const slug = file
        .slice(0, file.length - extname(file).length)
        .toLowerCase();
      const label = `${group.folder}/${file}`;
      const record = await group.model.findOne(group.find(slug));
      if (!record) {
        totals.noMatch.push(label);
        console.log(`  no matching item: ${label}`);
        continue;
      }
      if (record.image?.publicId && !replace) {
        totals.skipped += 1;
        continue;
      }
      const path = `${dir}/${file}`;
      if (statSync(path).size > MAX_BYTES) {
        totals.bad.push(`${label} (over 10 MB)`);
        continue;
      }
      const buffer = readFileSync(path);
      if (!detectImageType(buffer)) {
        totals.bad.push(`${label} (not a real JPEG, PNG or WebP)`);
        continue;
      }
      if (dryRun) {
        console.log(`  would upload ${label}`);
        totals.uploaded += 1;
        continue;
      }
      try {
        record.image = await uploadImage(buffer, {
          folder: group.folder,
          publicId: slug,
        });
        await record.save();
        totals.uploaded += 1;
        console.log(`  uploaded ${label}`);
      } catch (error) {
        totals.bad.push(`${label} (${error.message})`);
      }
    }
  }

  console.log(
    `\n${dryRun ? "Would upload" : "Uploaded"}: ${totals.uploaded}. Skipped (already had a picture): ${totals.skipped}.`,
  );
  if (totals.noMatch.length)
    console.log(
      `No matching item for ${totals.noMatch.length} file(s). Check the spelling against seed-images/FILENAMES.csv:\n- ${totals.noMatch.join("\n- ")}`,
    );
  if (totals.bad.length) {
    console.log(`Problems:\n- ${totals.bad.join("\n- ")}`);
    process.exitCode = 1;
  }
  for (const group of GROUPS) {
    const count = await group.model.countDocuments(
      group.model === ContentItem
        ? { type: "hero", image: { $exists: false } }
        : { image: { $exists: false } },
    );
    if (count)
      console.log(`Still without a picture: ${count} in ${group.folder}`);
  }
}

try {
  await main();
} catch (error) {
  console.error("Picture upload failed:", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
