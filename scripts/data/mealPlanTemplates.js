// OFFICIAL MEAL PLAN TEMPLATES. Each is a week of meals built from the seeded recipes (by recipe name).
// Calories are worked out from the recipes' foods, so they are estimates. These are general examples, not
// personalised or medical advice. Diet tags are worked out when seeding from the recipes used.
// day(breakfast, lunch, dinner, snack) where each meal is [recipe name, servings] or null.
import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);
const day = (breakfast, lunch, dinner, snack) => ({
  breakfast,
  lunch,
  dinner,
  snack,
});

const templates = [
  {
    name: "Balanced vegetarian week",
    description:
      "A varied vegetarian week with dal, vegetables, paneer and whole grains. About 1,700 kcal a day on average (1,350 to 1,900) and 65 g of protein.",
    days: [
      day(
        ["Moong dal chilla", 1],
        ["Rajma with jeera rice", 1],
        ["Palak paneer with roti", 1],
        ["Fruit and nut plate", 1],
      ),
      day(
        ["Vegetable oats upma", 1],
        ["Dal tadka with jowar roti", 1],
        ["Vegetable khichdi with curd", 1],
        ["Sprouts chaat", 1],
      ),
      day(
        ["Paneer paratha with curd", 1],
        ["Chole with brown rice", 1],
        ["Pasta with vegetables", 1],
        ["Roasted chana and peanut mix", 1],
      ),
      day(
        ["Idli with sambar", 1],
        ["Mixed vegetable pulao with raita", 1],
        ["Palak paneer with roti", 1],
        ["Greek yogurt berry bowl", 1],
      ),
      day(
        ["Vegetable poha with peanuts", 1],
        ["Rajma with jeera rice", 1],
        ["Dal and rice", 1],
        ["Hummus and vegetable sticks", 1],
      ),
      day(
        ["Masala dosa with sambar", 1],
        ["Quinoa vegetable bowl", 1],
        ["Lentil and vegetable soup", 1],
        ["Fruit and nut plate", 1],
      ),
      day(
        ["Oats and banana bowl", 1],
        ["Chole with brown rice", 1],
        ["Paneer roti plate", 1],
        ["Makhana roast", 1],
      ),
    ],
  },
  {
    name: "High-protein vegetarian week",
    description:
      "Paneer, soya, dal, sprouts and curd in most meals. About 1,900 kcal a day on average (1,550 to 2,150) and 85 g of protein.",
    days: [
      day(
        ["Moong dal chilla", 2],
        ["Soya chunk curry with rice", 1],
        ["Paneer roti plate", 1],
        ["Banana protein shake", 1],
      ),
      day(
        ["Greek yogurt berry bowl", 1],
        ["Dal tadka with jowar roti", 1],
        ["Tofu bhurji wrap", 1],
        ["Sprouts chaat", 1],
      ),
      day(
        ["Paneer paratha with curd", 1],
        ["Rajma with jeera rice", 1],
        ["Soya chunk curry with rice", 1],
        ["Roasted chana and peanut mix", 1],
      ),
      day(
        ["Besan omelette", 1],
        ["Palak paneer with roti", 1],
        ["Vegetable khichdi with curd", 1],
        ["Banana protein shake", 1],
      ),
      day(
        ["Moong dal chilla", 2],
        ["Chole with brown rice", 1],
        ["Paneer roti plate", 1],
        ["Hummus and vegetable sticks", 1],
      ),
      day(
        ["Peanut butter banana toast", 1],
        ["Soya chunk curry with rice", 1],
        ["Dal tadka with jowar roti", 1],
        ["Greek yogurt berry bowl", 1],
      ),
      day(
        ["Egg and avocado toast", 1],
        ["Rajma with jeera rice", 1],
        ["Palak paneer with roti", 1],
        ["Sprouts chaat", 1],
      ),
    ],
  },
  {
    name: "Lean non-vegetarian week",
    description:
      "Chicken, fish and eggs with vegetables and whole grains. About 1,900 kcal a day on average (1,400 to 2,350) and 125 g of protein.",
    days: [
      day(
        ["Egg bhurji with toast", 1],
        ["Chicken tikka salad bowl", 1],
        ["Fish curry with brown rice", 1],
        ["Fruit and nut plate", 1],
      ),
      day(
        ["Besan omelette", 1],
        ["Chicken rice bowl", 1],
        ["Tandoori chicken with salad", 1],
        ["Greek yogurt berry bowl", 1],
      ),
      day(
        ["Egg and avocado toast", 1],
        ["Egg curry with roti", 1],
        ["Grilled salmon with sweet potato", 1],
        ["Roasted chana and peanut mix", 1],
      ),
      day(
        ["Egg bhurji with toast", 1],
        ["Chicken curry with rice", 1],
        ["Chicken and vegetable soup", 1],
        ["Banana protein shake", 1],
      ),
      day(
        ["Vegetable oats upma", 1],
        ["Chicken tikka salad bowl", 1],
        ["Prawn stir-fry with vegetables", 1],
        ["Sprouts chaat", 1],
      ),
      day(
        ["Besan omelette", 1],
        ["Fish curry with brown rice", 1],
        ["Egg curry with roti", 1],
        ["Hummus and vegetable sticks", 1],
      ),
      day(
        ["Oats and banana bowl", 1],
        ["Chicken rice bowl", 1],
        ["Tandoori chicken with salad", 1],
        ["Fruit and nut plate", 1],
      ),
    ],
  },
  {
    name: "Plant-based week",
    description:
      "No meat, eggs or dairy. Built on pulses, soya, whole grains and vegetables. About 1,900 kcal a day on average (1,650 to 2,100) and 75 g of protein.",
    days: [
      day(
        ["Moong dal chilla", 1],
        ["Rajma with jeera rice", 1],
        ["Tofu bhurji wrap", 1],
        ["Fruit and nut plate", 1],
      ),
      day(
        ["Vegetable oats upma", 1],
        ["Chole with brown rice", 1],
        ["Lentil and vegetable soup", 1],
        ["Roasted chana and peanut mix", 1],
      ),
      day(
        ["Masala dosa with sambar", 1],
        ["Dal tadka with jowar roti", 1],
        ["Soya chunk curry with rice", 1],
        ["Hummus and vegetable sticks", 1],
      ),
      day(
        ["Moong dal chilla", 1],
        ["Quinoa vegetable bowl", 1],
        ["Pasta with vegetables", 1],
        ["Fruit and nut plate", 1],
      ),
      day(
        ["Vegetable oats upma", 1],
        ["Soya chunk curry with rice", 1],
        ["Tofu bhurji wrap", 1],
        ["Hummus and vegetable sticks", 1],
      ),
      day(
        ["Masala dosa with sambar", 1],
        ["Rajma with jeera rice", 1],
        ["Lentil and vegetable soup", 1],
        ["Roasted chana and peanut mix", 1],
      ),
      day(
        ["Moong dal chilla", 1],
        ["Chole with brown rice", 1],
        ["Dal tadka with jowar roti", 1],
        ["Fruit and nut plate", 1],
      ),
    ],
  },
  {
    name: "Light everyday Indian week",
    description:
      "Simple home-style meals with smaller portions. About 1,500 kcal a day on average (1,350 to 1,700) and 58 g of protein.",
    days: [
      day(
        ["Idli with sambar", 1],
        ["Dal and rice", 1],
        ["Vegetable khichdi with curd", 0.75],
        ["Sprouts chaat", 1],
      ),
      day(
        ["Vegetable poha with peanuts", 1],
        ["Dal tadka with jowar roti", 1],
        ["Lentil and vegetable soup", 1],
        ["Fruit and nut plate", 0.75],
      ),
      day(
        ["Moong dal chilla", 1],
        ["Mixed vegetable pulao with raita", 1],
        ["Palak paneer with roti", 0.75],
        ["Makhana roast", 1],
      ),
      day(
        ["Vegetable oats upma", 1],
        ["Dal and rice", 1],
        ["Vegetable khichdi with curd", 0.75],
        ["Sprouts chaat", 1],
      ),
      day(
        ["Idli with sambar", 1],
        ["Chole with brown rice", 0.75],
        ["Tofu bhurji wrap", 0.75],
        ["Fruit and nut plate", 0.75],
      ),
      day(
        ["Besan omelette", 1],
        ["Mixed vegetable pulao with raita", 1],
        ["Dal tadka with jowar roti", 0.75],
        ["Roasted chana and peanut mix", 0.75],
      ),
      day(
        ["Oats and banana bowl", 1],
        ["Rajma with jeera rice", 0.75],
        ["Vegetable khichdi with curd", 0.75],
        ["Makhana roast", 1],
      ),
    ],
  },
  {
    name: "Muscle gain week",
    description:
      "Higher calories and protein from eggs, chicken, fish, paneer and dairy. About 2,450 kcal a day on average (2,250 to 2,800) and 140 g of protein.",
    days: [
      day(
        ["Egg bhurji with toast", 2],
        ["Chicken curry with rice", 1.5],
        ["Fish curry with brown rice", 1.5],
        ["Banana protein shake", 1],
      ),
      day(
        ["Paneer paratha with curd", 2],
        ["Chicken rice bowl", 1.5],
        ["Egg curry with roti", 1.5],
        ["Banana protein shake", 1],
      ),
      day(
        ["Besan omelette", 2],
        ["Rajma with jeera rice", 1.5],
        ["Grilled salmon with sweet potato", 1.5],
        ["Peanut butter banana toast", 1],
      ),
      day(
        ["Egg and avocado toast", 2],
        ["Chicken tikka salad bowl", 1.5],
        ["Chicken curry with rice", 1.5],
        ["Banana protein shake", 1],
      ),
      day(
        ["Egg bhurji with toast", 2],
        ["Paneer roti plate", 1.5],
        ["Prawn stir-fry with vegetables", 1.5],
        ["Greek yogurt berry bowl", 1],
      ),
      day(
        ["Oats and banana bowl", 2],
        ["Chicken rice bowl", 1.5],
        ["Tandoori chicken with salad", 1.5],
        ["Peanut butter banana toast", 1],
      ),
      day(
        ["Paneer paratha with curd", 2],
        ["Fish curry with brown rice", 1.5],
        ["Egg curry with roti", 1.5],
        ["Banana protein shake", 1],
      ),
    ],
  },
];

// Portions are scaled so each template lands near its stated daily calories, then rounded to the nearest quarter serving.
const SCALES = {
  "Balanced vegetarian week": 1.35,
  "High-protein vegetarian week": 1.3,
  "Lean non-vegetarian week": 1.4,
  "Plant-based week": 1.4,
  "Light everyday Indian week": 1.45,
  "Muscle gain week": 1.07,
};
const quarter = (n) => Math.max(0.25, Math.round(n * 4) / 4);
export const mealPlanTemplates = templates.map((t) => ({
  ...t,
  days: t.days.map((d) =>
    Object.fromEntries(
      Object.entries(d).map(([meal, v]) => [
        meal,
        v && [v[0], quarter(v[1] * SCALES[t.name])],
      ]),
    ),
  ),
}));
