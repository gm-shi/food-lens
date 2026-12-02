import type { FoodItem, Supplement } from './db';
import { addNutrients, NUTRIENT_KEYS, roundNutrient, zeroNutrients, type Nutrients } from './nutrients';
import { KJ_PER_G } from './nrvHealth';

export function totals(items: FoodItem[], supplements: Supplement[] = []): Nutrients {
  const t = zeroNutrients();
  for (const i of items) addNutrients(t, i);
  for (const s of supplements) addNutrients(t, s.nutrients);
  for (const k of NUTRIENT_KEYS) t[k] = roundNutrient(k, t[k]);
  return t;
}

/** True when an item contributes something worth keeping. */
export function hasSubstance(item: FoodItem): boolean {
  return item.grams > 0 || item.energy > 0;
}

/** Rescale an item to a new weight using `basis` (the model's original estimate) as the per-gram reference. */
export function rescale(basis: FoodItem, grams: number): FoodItem {
  const g = Math.max(0, Math.round(grams));
  if (basis.grams <= 0) return { ...basis, grams: g };
  const r = g / basis.grams;
  const out = { ...basis, grams: g };
  // A nutrient the item has no value for (logged before it was estimated) stays unknown rather than becoming NaN.
  for (const k of NUTRIENT_KEYS) if (typeof basis[k] === 'number') out[k] = roundNutrient(k, basis[k] * r);
  return out;
}

/** Share of energy from protein, carbohydrate and fat in whole percent (Food Standards Code energy factors), or null when nothing was eaten. */
export function macroShares(t: Pick<Nutrients, 'protein' | 'carbs' | 'fat'>): { protein: number; carbs: number; fat: number } | null {
  const p = t.protein * KJ_PER_G.protein;
  const c = t.carbs * KJ_PER_G.carbs;
  const f = t.fat * KJ_PER_G.fat;
  const sum = p + c + f;
  if (!(sum > 0)) return null;
  const protein = Math.round((100 * p) / sum);
  const carbs = Math.round((100 * c) / sum);
  return { protein, carbs, fat: Math.max(0, 100 - protein - carbs) };
}
