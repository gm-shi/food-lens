/**
 * Australian reference values for healthy adults who are not pregnant or breastfeeding (health mode).
 * Sources, each figure read on the official page and re-checked by a second reader on 2026-12-03:
 * - NHMRC Nutrient Reference Values for Australia and New Zealand (eatforhealth.gov.au/nutrient-reference-values/...),
 *   including the 2017 sodium update and the chronic-disease chapter (macronutrient balance).
 * - Food Standards Code, Standard 1.2.8 (reference values behind "% daily intake" on labels) and Schedule 11 (energy factors).
 * - FSANZ caffeine safety assessment (P1056 SD1); Department of Health "BMI and waist".
 * See README "Reference values" for the page of every number.
 */
import type { NutrientKey } from './nutrients';
import type { Activity, Sex } from './settings';

/** The adult age bands the NRVs use. Under 19 is treated as 19-30: the app is for adults. */
export type AgeBand = '19-30' | '31-50' | '51-70' | '71+';

export function ageBandOf(age: number): AgeBand {
  if (age <= 30) return '19-30';
  if (age <= 50) return '31-50';
  if (age <= 70) return '51-70';
  return '71+';
}

interface Line {
  a: number;
  b: number;
}

/**
 * Schofield basal metabolic rate, weight only: BMR (MJ/day) = a × kg + b. The NRV energy chapter names the
 * equations without printing them; these coefficients reproduce every adult cell of its Table 3.
 */
export const SCHOFIELD: Record<Sex, { young: Line; middle: Line; older: Line }> = {
  male: { young: { a: 0.063, b: 2.896 }, middle: { a: 0.048, b: 3.653 }, older: { a: 0.049, b: 2.459 } },
  female: { young: { a: 0.062, b: 2.036 }, middle: { a: 0.034, b: 3.538 }, older: { a: 0.038, b: 2.755 } },
};

/**
 * BMR in MJ/day the way the NRV adult table builds it: Schofield 18-30 for 19-30 y, 30-60 for 31-50 y,
 * 60+ for over 70, and the average of the last two for 51-70 y.
 */
export function bmrMj(sex: Sex, age: number, kg: number): number {
  const eq = SCHOFIELD[sex];
  const of = (l: Line) => l.a * kg + l.b;
  switch (ageBandOf(age)) {
    case '19-30':
      return of(eq.young);
    case '31-50':
      return of(eq.middle);
    case '51-70':
      return (of(eq.middle) + of(eq.older)) / 2;
    default:
      return of(eq.older);
  }
}

/**
 * Physical activity level, the multiple of BMR (NRV energy chapter, Tables 3 and 4): 1.4 very sedentary (seated work
 * with little movement), 1.6 light (seated work with some walking), 1.8 moderate (mostly standing or walking),
 * 2.0 heavy (heavy work or very active leisure). The keys are the stored names; see `Activity` in settings.ts.
 */
export const HEALTH_PAL: Record<Activity, number> = { low: 1.4, moderate: 1.6, high: 1.8, intense: 2.0 };

/** The average adult diet behind label "% daily intake" figures (Standard 1.2.8); the target until a profile is filled in. */
export const REFERENCE_ENERGY_KJ = 8700;

/** Healthy weight for adults: BMI 18.5 to 24.9 (Department of Health). */
export const BMI_HEALTHY = { min: 18.5, max: 24.9 };
/** The NRV energy chapter works out a "desirable" requirement from the weight at BMI 22.0 when BMI is 25 or more. */
export const BMI_REFERENCE = 22;

/** Schedule 11 energy factors, kJ per gram. */
export const KJ_PER_G = { protein: 17, carbs: 17, fat: 37 };

/** Acceptable macronutrient distribution ranges, percent of energy (NRV chronic-disease chapter). */
export const AMDR = { protein: [15, 25], carbs: [45, 65], fat: [20, 35] } as const;

/** Saturated and trans fats together: no more than 10% of energy (NRV chronic-disease chapter). */
export const SAT_FAT_ENERGY_SHARE = 0.1;
/**
 * Total sugars: the label reference value of 90 g on an 8700 kJ diet (Standard 1.2.8), scaled to the energy target.
 * A reference, not a health limit: Australia sets no daily figure for sugars.
 */
export const SUGARS_REFERENCE_G = 90;
/** Sodium: suggested dietary target of 2000 mg/day for adults (NRV, 2017 update). */
export const SODIUM_SDT_MG = 2000;
/** Caffeine: up to 400 mg/day is not associated with harm in adults who are not pregnant (FSANZ P1056 safety assessment). */
export const CAFFEINE_ADULT_MG = 400;

/**
 * "Lose fat": 2500 kJ a day below maintenance. The only Australian figure there is: NHMRC's 2013 clinical guideline
 * for overweight and obesity (recommendation 10), rescinded in 2019 with no replacement published yet. Ming chose it
 * on 2026-12-03, with two guards the app adds itself: never below BMR, and not applied under BMI 18.5.
 */
export const LOSE_DEFICIT_KJ = 2500;
/**
 * "Build muscle": 1500 kJ a day above maintenance. No Australian government figure exists; this modest surplus is
 * the app's own starting point (Ming's choice, 2026-12-03).
 */
export const GAIN_SURPLUS_KJ = 1500;
/**
 * Protein with either of those goals: 1.6 g per kg body weight a day. Australian Institute of Sport: 1.2-1.6 g/kg
 * for heavy training, 1.6-2.4 g/kg when losing weight while keeping muscle.
 */
export const GOAL_PROTEIN_PER_KG = 1.6;
/** The NRVs set no gram limit for protein and suggest 25% of energy as a prudent upper level. */
export const PROTEIN_MAX_ENERGY_SHARE = 0.25;

/**
 * Fluids, adults 19 and over: AI 2.6 L/day for men (about 10 cups) and 2.1 L/day for women (about 8 cups), the
 * same in every adult age band (NHMRC NRV "Water", eatforhealth.gov.au/nutrient-reference-values/nutrients/water).
 * The figure is for all fluids, "including plain water, milk and other drinks". Read on the page 2026-12-06.
 */
export const FLUIDS_ML: Record<Sex, number> = { male: 2600, female: 2100 };
/** A cup in the NRV's "about 10 cups" is 250 mL. */
export const CUP_ML = 250;

/** Protein RDI in g per kg body weight, and for the reference adult (76 kg man, 61 kg woman) in g/day. */
export const PROTEIN_RDI: Record<Sex, { perKg: number; perKgOver70: number; grams: number; gramsOver70: number }> = {
  male: { perKg: 0.84, perKgOver70: 1.07, grams: 64, gramsOver70: 81 },
  female: { perKg: 0.75, perKgOver70: 0.94, grams: 46, gramsOver70: 57 },
};

export interface HealthNrv {
  value: number;
  /** upper level of intake where one is set and meaningful for a food diary */
  upper?: number;
  kind: 'target' | 'limit';
}

/**
 * RDI or AI for one nutrient. Energy, protein, saturated fat and sugars depend on body weight or the energy
 * target and are worked out in targets.ts. No upper level is shown for folate (the 1000 µg UL is for folic acid
 * only) or vitamin A (the 3000 µg UL is for preformed retinol only; a photo estimate is total retinol equivalents).
 */
export function healthNrv(key: NutrientKey, sex: Sex, age: number): HealthNrv | null {
  const band = ageBandOf(age);
  const man = sex === 'male';
  switch (key) {
    case 'fiber':
      return { value: man ? 30 : 25, kind: 'target' };
    case 'calcium':
      // 1300 mg from 51 for women and over 70 for men
      return { value: band === '71+' || (!man && band === '51-70') ? 1300 : 1000, upper: 2500, kind: 'target' };
    case 'iron':
      // 18 mg for women to 50, 8 mg after; 8 mg for men
      return { value: !man && (band === '19-30' || band === '31-50') ? 18 : 8, upper: 45, kind: 'target' };
    case 'folate':
      return { value: 400, kind: 'target' };
    case 'vitC':
      return { value: 45, kind: 'target' };
    case 'vitA':
      return { value: man ? 900 : 700, kind: 'target' };
    case 'dha':
      // AI for total long-chain omega-3 (DHA + EPA + DPA)
      return { value: man ? 160 : 90, upper: 3000, kind: 'target' };
    case 'iodine':
      return { value: 150, upper: 1100, kind: 'target' };
    case 'vitD':
      return { value: band === '71+' ? 15 : band === '51-70' ? 10 : 5, upper: 80, kind: 'target' };
    case 'caffeine':
      return { value: CAFFEINE_ADULT_MG, kind: 'limit' };
    case 'sodium':
      return { value: SODIUM_SDT_MG, kind: 'limit' };
    default:
      return null;
  }
}
