// The "diet" list filter shared by foods and recipes. Tags are nested: vegan items are also tagged vegetarian and eggetarian,
// vegetarian items are also tagged eggetarian, and egg dishes carry only eggetarian. Meat and fish items carry
// non_vegetarian (foods) or no vegetarian-family tag at all (recipes that mix ingredients).
//   vegetarian, vegan, eggetarian, gluten_free, dairy_free  -> the item must carry ALL of the listed tags
//   non_vegetarian -> "meat or fish": the item must NOT be tagged eggetarian (which every vegetarian and egg-only item is)
export function dietFilter(diet) {
  if (!diet?.length) return undefined;
  const tags = diet.filter((d) => d !== 'non_vegetarian');
  const filter = {};
  if (tags.length) filter.$all = tags;
  if (diet.includes('non_vegetarian')) filter.$nin = ['eggetarian'];
  return filter;
}
