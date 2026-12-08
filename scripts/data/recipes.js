// SAMPLE RECIPES FOR DEVELOPMENT. They use the sample foods from foods.js (ingredient amounts are for the
// whole recipe, in g or ml). Nutrition is never stored here: it is calculated from the foods, which are unverified
// samples, so the numbers are approximate. Saved with isSample = true.
// Ingredient format: [food slug, amount, optional note]

const r = (name, mealTypes, cuisine, servings, prepMinutes, cookMinutes, dietTags, ingredients, steps, description) => ({
  name, mealTypes, cuisine, servings, prepMinutes, cookMinutes, dietTags, description,
  ingredients: ingredients.map(([food, quantity, note]) => ({ food, quantity, note })),
  steps,
});

export const recipes = [
  r('Vegetable poha with peanuts', ['breakfast'], 'indian', 2, 10, 10, ['vegetarian', 'eggetarian', 'dairy_free'],
    [['poha-cooked', 300], ['peanuts-roasted', 30, 'roasted'], ['tomato-raw', 100, 'chopped']],
    ['Warm a pan and lightly cook the tomato until soft.', 'Add the poha and peanuts and stir gently for two minutes.', 'Serve warm.'],
    'A light, quick breakfast.'),
  r('Dal and rice', ['lunch', 'dinner'], 'indian', 2, 10, 30, ['vegan', 'vegetarian', 'eggetarian', 'gluten_free', 'dairy_free'],
    [['toor-dal-cooked', 300], ['white-rice-cooked', 300], ['cucumber-raw', 120, 'sliced, on the side']],
    ['Reheat the cooked dal until hot.', 'Serve over the rice with sliced cucumber on the side.'],
    'Everyday comfort food using cooked dal and rice.'),
  r('Paneer roti plate', ['lunch', 'dinner'], 'indian', 2, 10, 15, ['vegetarian', 'eggetarian'],
    [['paneer', 150, 'cubed'], ['roti-whole-wheat-chapati', 160], ['cucumber-raw', 100, 'sliced'], ['tomato-raw', 100, 'sliced']],
    ['Lightly pan-fry the paneer cubes until golden.', 'Serve with warm roti and sliced cucumber and tomato.'],
    'A simple high-protein vegetarian plate.'),
  r('Idli with sambar', ['breakfast'], 'indian', 2, 5, 15, ['vegan', 'vegetarian', 'eggetarian', 'gluten_free', 'dairy_free'],
    [['idli', 160, 'about four idlis'], ['sambar', 300]],
    ['Steam or reheat the idlis until soft.', 'Warm the sambar and serve alongside.'],
    'A classic South Indian breakfast.'),
  r('Oats and banana bowl', ['breakfast', 'snack'], 'international', 2, 5, 5, ['vegetarian', 'eggetarian'],
    [['oats-dry-rolled', 80], ['milk-whole', 300, 'warmed'], ['banana', 120, 'sliced'], ['almonds', 20, 'chopped']],
    ['Warm the milk and stir in the oats for a few minutes until thick.', 'Top with sliced banana and almonds.'],
    'Warm, filling and quick.'),
  r('Chicken rice bowl', ['lunch', 'dinner'], 'international', 2, 15, 20, ['gluten_free', 'dairy_free', 'non_vegetarian'],
    [['chicken-breast-cooked', 240, 'sliced'], ['white-rice-cooked', 300], ['broccoli-cooked', 160], ['olive-oil', 14]],
    ['Warm the rice and broccoli.', 'Slice the chicken and arrange everything in bowls.', 'Drizzle with olive oil.'],
    'A balanced bowl with protein, grains and vegetables.'),
  r('Egg and avocado toast', ['breakfast', 'snack'], 'international', 1, 5, 5, ['eggetarian'],
    [['whole-wheat-bread', 60, 'toasted'], ['egg-boiled', 100, 'sliced'], ['avocado', 100, 'mashed']],
    ['Spread the mashed avocado on the toast.', 'Top with the sliced boiled egg.'],
    'A quick protein-rich breakfast.'),
];
