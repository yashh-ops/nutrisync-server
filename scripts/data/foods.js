// SAMPLE DATA FOR DEVELOPMENT. Values are rounded, approximate typical figures per 100 g (or 100 ml),
// written by hand for testing. They are NOT verified and must be checked against a reliable source
// (for example India's IFCT tables or USDA FoodData Central) before real use.
// Every food is saved with dataSource.kind = "sample" and verified = false.

export const SAMPLE_NOTE =
  'Approximate sample value for development. Not verified; replace with values from a reliable source.';

export const categories = [
  { name: 'Grains & Breads', sortOrder: 1 },
  { name: 'Pulses & Legumes', sortOrder: 2 },
  { name: 'Dairy & Eggs', sortOrder: 3 },
  { name: 'Vegetables', sortOrder: 4 },
  { name: 'Fruits', sortOrder: 5 },
  { name: 'Meat, Fish & Soy', sortOrder: 6 },
  { name: 'Nuts & Seeds', sortOrder: 7 },
  { name: 'Oils, Fats & Sugar', sortOrder: 8 },
  { name: 'Prepared Dishes', sortOrder: 9 },
  { name: 'Beverages', sortOrder: 10 },
];

const VEGAN = ['vegan', 'vegetarian', 'eggetarian'];
const VEG = ['vegetarian', 'eggetarian'];
const EGG = ['eggetarian'];
const NONVEG = ['non_vegetarian'];

// f(name, category, cuisine, unit, [kcal, protein, carbs, fat, fibre], [servings], tags, aliases)
const f = (name, category, cuisine, baseUnit, [calories, proteinG, carbsG, fatG, fiberG], servings, dietTags, aliases = [], description = '') => ({
  name, category, cuisine, baseUnit, aliases, description, dietTags,
  nutrition: { calories, proteinG, carbsG, fatG, fiberG },
  servings: servings.map(([label, amount]) => ({ label, amount })),
});
const gf = (tags) => [...tags, 'gluten_free'];
const df = (tags) => [...tags, 'dairy_free'];
const both = (tags) => [...tags, 'gluten_free', 'dairy_free'];

export const foods = [
  // Grains & breads
  f('Roti (whole wheat chapati)', 'Grains & Breads', 'indian', 'g', [300, 9, 56, 3.5, 5], [['1 medium roti', 40]], df(VEGAN), ['Chapati', 'Phulka'], 'Plain whole wheat flatbread, no oil.'),
  f('White rice, cooked', 'Grains & Breads', 'indian', 'g', [130, 2.7, 28, 0.3, 0.4], [['1 katori (cooked)', 150], ['1 cup (cooked)', 160]], both(VEGAN), ['Steamed rice', 'Chawal']),
  f('Poha (cooked)', 'Grains & Breads', 'indian', 'g', [130, 2.5, 25, 2.5, 1.5], [['1 plate', 150]], both(VEGAN), ['Flattened rice'], 'Lightly cooked with oil, onion and spices.'),
  f('Upma', 'Grains & Breads', 'indian', 'g', [150, 3.5, 24, 4.5, 2], [['1 plate', 150]], df(VEGAN), ['Rava upma']),
  f('Whole wheat bread', 'Grains & Breads', 'international', 'g', [247, 13, 41, 3.4, 7], [['1 slice', 30]], df(VEGAN)),
  f('Oats, dry (rolled)', 'Grains & Breads', 'international', 'g', [379, 13, 68, 6.5, 10], [['1/2 cup dry', 40]], df(VEGAN), ['Rolled oats', 'Porridge oats']),
  f('Pasta, cooked', 'Grains & Breads', 'international', 'g', [158, 5.8, 31, 0.9, 1.8], [['1 cup cooked', 140]], df(VEGAN), ['Spaghetti']),
  f('Quinoa, cooked', 'Grains & Breads', 'international', 'g', [120, 4.4, 21, 1.9, 2.8], [['1 cup cooked', 185]], both(VEGAN)),
  // Pulses & legumes
  f('Toor dal, cooked', 'Pulses & Legumes', 'indian', 'g', [110, 6.5, 18, 1.5, 4], [['1 katori', 150]], both(VEGAN), ['Arhar dal', 'Pigeon pea dal']),
  f('Moong dal, cooked', 'Pulses & Legumes', 'indian', 'g', [105, 7, 19, 0.4, 4], [['1 katori', 150]], both(VEGAN), ['Green gram dal']),
  f('Rajma, cooked', 'Pulses & Legumes', 'indian', 'g', [127, 8.7, 22.8, 0.5, 6.4], [['1 katori', 150]], both(VEGAN), ['Kidney beans']),
  f('Chana masala', 'Pulses & Legumes', 'indian', 'g', [150, 6, 20, 5, 5], [['1 katori', 150]], df(VEGAN), ['Chole'], 'Chickpea curry; values vary a lot by recipe.'),
  // Dairy & eggs
  f('Paneer', 'Dairy & Eggs', 'indian', 'g', [290, 18, 3.5, 22, 0], [['50 g piece', 50], ['100 g', 100]], gf(VEG), ['Cottage cheese']),
  f('Curd (dahi), whole milk', 'Dairy & Eggs', 'indian', 'g', [61, 3.5, 4.7, 3.3, 0], [['1 katori', 150]], gf(VEG), ['Yogurt', 'Dahi']),
  f('Greek yogurt, plain', 'Dairy & Eggs', 'international', 'g', [97, 9, 4, 5, 0], [['1 small cup', 150]], gf(VEG)),
  f('Egg, boiled', 'Dairy & Eggs', 'international', 'g', [155, 13, 1.1, 11, 0], [['1 large egg', 50]], both(EGG), ['Anda']),
  f('Milk, whole', 'Dairy & Eggs', 'indian', 'ml', [62, 3.2, 4.8, 3.3, 0], [['1 glass', 200], ['1 cup', 240]], gf(VEG), ['Doodh']),
  // Vegetables
  f('Potato, boiled', 'Vegetables', 'indian', 'g', [87, 1.9, 20, 0.1, 1.8], [['1 medium potato', 150]], both(VEGAN), ['Aloo']),
  f('Spinach, cooked', 'Vegetables', 'international', 'g', [23, 3, 3.8, 0.3, 2.4], [['1 katori', 100]], both(VEGAN), ['Palak']),
  f('Broccoli, cooked', 'Vegetables', 'international', 'g', [35, 2.4, 7.2, 0.4, 3.3], [['1 cup', 160]], both(VEGAN)),
  f('Tomato, raw', 'Vegetables', 'indian', 'g', [18, 0.9, 3.9, 0.2, 1.2], [['1 medium tomato', 120]], both(VEGAN), ['Tamatar']),
  f('Cucumber, raw', 'Vegetables', 'indian', 'g', [15, 0.7, 3.6, 0.1, 0.5], [['1 cup sliced', 120]], both(VEGAN), ['Kheera']),
  f('Sweet potato, baked', 'Vegetables', 'international', 'g', [90, 2, 21, 0.2, 3.3], [['1 medium', 130]], both(VEGAN), ['Shakarkandi']),
  // Fruits
  f('Banana', 'Fruits', 'indian', 'g', [89, 1.1, 23, 0.3, 2.6], [['1 medium banana', 118]], both(VEGAN), ['Kela']),
  f('Apple', 'Fruits', 'international', 'g', [52, 0.3, 14, 0.2, 2.4], [['1 medium apple', 180]], both(VEGAN), ['Seb']),
  f('Mango', 'Fruits', 'indian', 'g', [60, 0.8, 15, 0.4, 1.6], [['1 cup sliced', 165]], both(VEGAN), ['Aam']),
  f('Papaya', 'Fruits', 'indian', 'g', [43, 0.5, 11, 0.3, 1.7], [['1 cup cubes', 145]], both(VEGAN), ['Papita']),
  f('Avocado', 'Fruits', 'international', 'g', [160, 2, 8.5, 14.7, 6.7], [['1/2 avocado', 100]], both(VEGAN)),
  // Meat, fish & soy
  f('Chicken breast, cooked', 'Meat, Fish & Soy', 'international', 'g', [165, 31, 0, 3.6, 0], [['1 small breast', 120]], both(NONVEG)),
  f('Chicken curry', 'Meat, Fish & Soy', 'indian', 'g', [160, 14, 4, 9.5, 1], [['1 katori', 150]], df(NONVEG), [], 'Home-style curry; values vary a lot by recipe.'),
  f('Salmon, cooked', 'Meat, Fish & Soy', 'international', 'g', [206, 22, 0, 12, 0], [['1 fillet', 150]], both(NONVEG)),
  f('Tofu, firm', 'Meat, Fish & Soy', 'international', 'g', [144, 17, 3, 9, 2], [['100 g', 100]], both(VEGAN)),
  // Nuts & seeds
  f('Almonds', 'Nuts & Seeds', 'indian', 'g', [579, 21, 22, 50, 12.5], [['10 almonds', 12]], both(VEGAN), ['Badam']),
  f('Peanuts, roasted', 'Nuts & Seeds', 'indian', 'g', [585, 25, 21, 50, 8], [['1 handful', 30]], both(VEGAN), ['Moongphali']),
  // Oils, fats & sugar
  f('Ghee', 'Oils, Fats & Sugar', 'indian', 'g', [900, 0, 0, 100, 0], [['1 teaspoon', 5]], gf(VEG), ['Clarified butter']),
  f('Olive oil', 'Oils, Fats & Sugar', 'international', 'g', [884, 0, 0, 100, 0], [['1 tablespoon', 14]], both(VEGAN)),
  f('Butter', 'Oils, Fats & Sugar', 'international', 'g', [717, 0.9, 0.1, 81, 0], [['1 teaspoon', 5]], gf(VEG)),
  f('Sugar', 'Oils, Fats & Sugar', 'international', 'g', [387, 0, 100, 0, 0], [['1 teaspoon', 4]], both(VEGAN), ['Cheeni']),
  // Prepared dishes
  f('Idli', 'Prepared Dishes', 'indian', 'g', [132, 4, 28, 0.5, 1], [['1 idli', 40]], both(VEGAN), [], 'Steamed rice and lentil cake.'),
  f('Plain dosa', 'Prepared Dishes', 'indian', 'g', [166, 4, 29, 3.7, 1.5], [['1 dosa', 90]], both(VEGAN)),
  f('Sambar', 'Prepared Dishes', 'indian', 'g', [55, 2.5, 8, 1.5, 2], [['1 katori', 150]], both(VEGAN)),
  f('Aloo paratha', 'Prepared Dishes', 'indian', 'g', [270, 6, 38, 10, 3], [['1 paratha', 100]], df(VEG), ['Potato flatbread']),
  f('Samosa', 'Prepared Dishes', 'indian', 'g', [262, 4, 30, 14, 2.5], [['1 samosa', 60]], df(VEG), [], 'Deep-fried potato samosa.'),
  f('Chicken biryani', 'Prepared Dishes', 'indian', 'g', [170, 8, 22, 5.5, 1], [['1 plate', 250]], gf(NONVEG), [], 'Values vary a lot by recipe.'),
  // Beverages
  f('Masala chai (with milk and sugar)', 'Beverages', 'indian', 'ml', [50, 1.5, 7, 1.8, 0], [['1 cup', 150]], gf(VEG), ['Tea', 'Chai']),
  f('Orange juice', 'Beverages', 'international', 'ml', [45, 0.7, 10.4, 0.2, 0.2], [['1 glass', 250]], both(VEGAN)),
];
