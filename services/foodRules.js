// All nutrition values are per 100 g (or 100 ml). "Carbohydrates" means TOTAL carbohydrates, including fibre,
// as on a nutrition label. These checks catch typos; they do not prove a value is correct.
export function nutritionProblems(n) {
  const problems = [];
  const { calories, proteinG, carbsG, fatG, fiberG, sugarG, saturatedFatG } = n;

  if (proteinG + carbsG + fatG > 100.5) {
    problems.push('Protein, carbohydrates and fat together cannot exceed 100 g per 100 g or 100 ml.');
  }
  if (fiberG !== undefined && fiberG !== null && fiberG > carbsG + 0.5) {
    problems.push('Fibre cannot be more than total carbohydrates (carbohydrates include fibre).');
  }
  if (sugarG !== undefined && sugarG !== null && sugarG > carbsG + 0.5) {
    problems.push('Sugar cannot be more than total carbohydrates.');
  }
  if (saturatedFatG !== undefined && saturatedFatG !== null && saturatedFatG > fatG + 0.5) {
    problems.push('Saturated fat cannot be more than total fat.');
  }

  // Energy from macros (4/4/9 kcal per gram) should be roughly the stated calories.
  const estimated = 4 * proteinG + 4 * carbsG + 9 * fatG;
  const tolerance = Math.max(30, 0.3 * calories);
  if (Math.abs(calories - estimated) > tolerance) {
    problems.push(`Calories (${calories}) do not match the macros (about ${Math.round(estimated)} kcal). Check for typos.`);
  }
  return problems;
}
