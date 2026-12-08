// SITE CONTENT for the public landing page, managed later from the admin Content page.
// Written to match what the app actually does. No claims about medical results, and links only point at pages
// that exist in the app. Statuses are set by the seeder (published unless --draft).
const c = (type, title, body = '', extra = {}) => ({ type, title, body, ...extra });

export const siteContent = [
  // Hero banners: text here, pictures added later (seed-images/content/hero-landing.jpg and hero-dashboard.jpg, or the admin Content page)
  c('hero', 'Healthy food, better habits', 'Real ingredients, simple plans and a daily log you can keep up with.', { slot: 'landing', linkUrl: '/register', linkLabel: 'Create an account' }),
  c('hero', 'Plan your week', 'Pick a ready-made meal plan or build your own, then log each day against your targets.', { slot: 'dashboard', linkUrl: '/meal-plans', linkLabel: 'Open meal plans' }),

  // Header and footer links
  c('nav', 'Recipes', '', { slot: 'header', linkUrl: '/recipes', sortOrder: 1 }),
  c('nav', 'Workouts', '', { slot: 'header', linkUrl: '/workouts', sortOrder: 2 }),
  c('nav', 'Exercises', '', { slot: 'header', linkUrl: '/exercises', sortOrder: 3 }),
  c('nav', 'Foods', '', { slot: 'footer', linkUrl: '/foods', sortOrder: 1 }),
  c('nav', 'Recipes', '', { slot: 'footer', linkUrl: '/recipes', sortOrder: 2 }),
  c('nav', 'Workout plans', '', { slot: 'footer', linkUrl: '/workouts', sortOrder: 3 }),
  c('nav', 'Exercise library', '', { slot: 'footer', linkUrl: '/exercises', sortOrder: 4 }),

  // Banner
  c('banner', 'Ready-made weekly meal plans are now available', 'Copy one into your account and change it however you like.', { linkUrl: '/register', linkLabel: 'Create an account', sortOrder: 1 }),

  // Announcements
  c('announcement', 'Larger food and recipe library', 'The food list now covers common Indian staples, regional dishes, fruit, vegetables, dairy, meat and fish. Values are rounded estimates, so check labels when you need exact numbers.', { sortOrder: 1 }),
  c('announcement', 'New workout plans', 'Ten programmes are available, from a no-equipment home routine to a barbell strength block. Each exercise has short written instructions.', { linkUrl: '/workouts', linkLabel: 'See workout plans', sortOrder: 2 }),

  // Sections
  c('section', 'How your targets are worked out', 'Your daily calorie target is an estimate from your age, height, weight, activity level and goal, using a standard published equation. Protein, carbohydrate and fat targets follow from it. You can override any target in your profile.', { slot: 'home', sortOrder: 1 }),
  c('section', 'Your data stays yours', 'Administrators can see totals across all users but not your meals, weights or measurements. You can download everything you have saved or delete your account at any time from your profile.', { slot: 'home', sortOrder: 2 }),

  // FAQs
  c('faq', 'Is NutriSync free?', 'Yes. There is no paid tier at the moment.', { sortOrder: 1 }),
  c('faq', 'Where do the nutrition values come from?', 'They are rounded typical values per 100 g or 100 ml, consistent with published food composition tables such as the Indian IFCT and USDA FoodData Central. They are estimates and are not checked item by item, so use package labels when you need precision.', { sortOrder: 2 }),
  c('faq', 'Is this medical advice?', 'No. Targets and plans are general estimates. If you have a medical condition, are pregnant, or are under 18, talk to a doctor or registered dietitian before changing how you eat or exercise.', { sortOrder: 3 }),
  c('faq', 'Can I log food that is not in the list?', 'Not yet. Choose the closest item and adjust the amount. If a common food is missing, tell us and an administrator can add it.', { sortOrder: 4 }),
  c('faq', 'Can I use pounds, feet and inches or fluid ounces?', 'Yes, unless the site administrator has limited the app to metric units. You can switch units in your profile and on the water page. Your data is stored in metric, so switching never loses anything.', { sortOrder: 5 }),
  c('faq', 'What are the ready-made meal plans?', 'They are one-week example plans made from the recipes in the app. When you copy one it becomes your own plan, so changing it does not affect anyone else, and later changes to the original do not change your copy.', { sortOrder: 6 }),
  c('faq', 'Do the workout plans suit beginners?', 'Each plan is marked beginner, intermediate or advanced. Start with a beginner plan if you are new to exercise, use light weights while you learn each movement, and stop if something hurts.', { sortOrder: 7 }),
  c('faq', 'How do I delete my account?', 'Open your profile, find the Your data section and choose Delete my account. You will be asked for your password, and your data is removed.', { sortOrder: 8 }),

  // SEO
  c('seo', 'NutriSync: food, water and workout tracking', 'Track meals, water, workouts and goals with Indian and international foods, recipes, weekly meal plans and workout programmes.', { slot: 'home' }),
  c('seo', 'Food database | NutriSync', 'Search calories and macros for Indian and international foods, with common serving sizes.', { slot: 'foods' }),
  c('seo', 'Healthy recipes with nutrition | NutriSync', 'Browse recipes with calories and macros per serving, scaled to the portion you want.', { slot: 'recipes' }),
  c('seo', 'Exercise library | NutriSync', 'Exercises with muscles worked, equipment, difficulty and step-by-step instructions.', { slot: 'exercises' }),
  c('seo', 'Workout plans | NutriSync', 'Beginner to advanced workout programmes for strength, muscle, endurance and general fitness.', { slot: 'workout-plans' }),
];
