import type { FoodItem } from './db';
import { KJ_PER_KCAL } from './energy';
import { NUTRIENTS, type NutrientKey } from './nutrients';
import { ENERGY_ADD_MJ, KCAL_PER_MJ, NRV, PAL, PREGNANCY_FLUIDS_ML, SCHOFIELD_WOMEN, T1_GAIN, WEIGHT_GAIN, type GainBand } from './nrv';
import {
  BMI_HEALTHY,
  FLUIDS_ML,
  GAIN_SURPLUS_KJ,
  GOAL_PROTEIN_PER_KG,
  HEALTH_PAL,
  KJ_PER_G,
  LOSE_DEFICIT_KJ,
  PROTEIN_MAX_ENERGY_SHARE,
  PROTEIN_RDI,
  REFERENCE_ENERGY_KJ,
  SAT_FAT_ENERGY_SHARE,
  SUGARS_REFERENCE_G,
  bmrMj,
  healthNrv,
  type HealthNrv,
} from './nrvHealth';
import type { Activity, Goal, Profile, Settings, Sex } from './settings';

export type Trimester = 1 | 2 | 3;

export interface Target {
  key: NutrientKey;
  value: number;
  kind: 'target' | 'limit';
  upper?: number;
  overridden: boolean;
  /** A 'limit' that is a label reference value rather than a health limit (sugars) */
  reference?: boolean;
}

const DAY = 86_400_000;

/** Completed weeks of pregnancy from the due date (40 weeks = 280 days). */
export function pregnancyWeek(dueDate: string, now: number = Date.now()): number | null {
  const d = daysUntilDue(dueDate, now);
  if (d === null) return null;
  return Math.max(0, Math.min(44, Math.floor((280 - d) / 7)));
}

/** Whole local calendar days from `now` to the due date (YYYY-MM-DD), DST-safe. */
export function daysUntilDue(dueDate: string, now: number = Date.now()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueDate);
  if (!m) return null;
  const due = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  if (!Number.isFinite(due)) return null;
  const n = new Date(now);
  const today = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  return Math.round((due - today) / DAY);
}

/** Fractional pregnancy week for charting (not clamped to whole weeks). */
export function pregnancyWeekExact(dueDate: string, at: number): number | null {
  const d = daysUntilDue(dueDate, at);
  return d === null ? null : (280 - d) / 7;
}

export function trimesterOf(week: number): Trimester {
  if (week <= 12) return 1;
  if (week <= 27) return 2;
  return 3;
}

export function bmi(kg: number, heightCm: number): number {
  const m = heightCm / 100;
  return m > 0 ? kg / (m * m) : 0;
}

export type BmiCategory = keyof typeof WEIGHT_GAIN;

export function bmiCategory(b: number): BmiCategory {
  if (b < 18.5) return 'underweight';
  if (b < 25) return 'healthy';
  if (b < 30) return 'overweight';
  return 'obese';
}

export function gainBand(profile: Profile): GainBand {
  return WEIGHT_GAIN[bmiCategory(bmi(profile.prePregnancyKg, profile.heightCm))];
}

/** Suggested cumulative gain (kg) at a given week: 0.5-2 kg across trimester 1, then the weekly rate. */
export function expectedGain(profile: Profile, week: number): { min: number; max: number } {
  const band = gainBand(profile);
  if (week <= 13) {
    const f = week / 13;
    return { min: T1_GAIN.min * f, max: T1_GAIN.max * f };
  }
  const w = week - 13;
  return {
    min: Math.min(band.totalMin, T1_GAIN.min + band.rateMin * w),
    max: Math.min(band.totalMax, T1_GAIN.max + band.rateMax * w),
  };
}

/** Energy (kcal/day): Schofield BMR on pre-pregnancy weight × PAL, plus trimester additions. */
export function energyTarget(profile: Profile, trimester: Trimester): number {
  // The NRV energy table's first adult band is 19-30 years, so 30 still uses the younger equation.
  const eq = profile.age <= 30 ? SCHOFIELD_WOMEN.young : SCHOFIELD_WOMEN.middle;
  const bmrMj = eq.a * profile.prePregnancyKg + eq.b;
  const add = trimester === 2 ? ENERGY_ADD_MJ.t2 : trimester === 3 ? ENERGY_ADD_MJ.t3 : 0;
  // 'intense' exists for health mode only; a pregnancy profile that carries it is read as 'high'.
  const kcal = (bmrMj * PAL[profile.activity === 'intense' ? 'high' : profile.activity] + add) * KCAL_PER_MJ;
  return Math.round(kcal / 10) * 10;
}

/** Nutrients worth showing first in each trimester (energy is always shown on top). */
export const PRIORITY: Record<Trimester, NutrientKey[]> = {
  1: ['folate', 'iron', 'protein', 'iodine', 'fiber', 'vitC'],
  2: ['iron', 'calcium', 'protein', 'dha', 'fiber', 'folate'],
  3: ['iron', 'calcium', 'dha', 'protein', 'fiber', 'vitC'],
};

/** Full display order for the expanded list. */
export const DISPLAY_ORDER: NutrientKey[] = ['protein', 'fiber', 'calcium', 'iron', 'folate', 'iodine', 'dha', 'vitC', 'vitA', 'vitD', 'caffeine'];

export function targetsFor(profile: Profile | null, overrides: Partial<Record<NutrientKey, number>>, trimester: Trimester): Target[] {
  const out: Target[] = [];
  const energy = overrides.energy ?? (profile ? energyTarget(profile, trimester) : 2000);
  out.push({ key: 'energy', value: energy, kind: 'target', overridden: overrides.energy !== undefined });
  for (const key of DISPLAY_ORDER) {
    const n = NRV[key];
    if (!n) continue;
    const o = overrides[key];
    const base = trimester === 1 && n.t1 !== undefined ? n.t1 : n.value;
    out.push({ key, value: o ?? base, kind: n.kind, upper: n.upper, overridden: o !== undefined });
  }
  return out;
}

export function unitOf(key: NutrientKey): string {
  return NUTRIENTS[key].unit;
}

// ---------------------------------------------------------------------------------------------------
// Health mode: adults who are not pregnant. Reference values and their sources are in nrvHealth.ts.

/** What health mode knows about the person; anything missing is null and a reference figure stands in. */
export interface HealthPerson {
  sex: Sex | null;
  age: number | null;
  heightCm: number | null;
  /** The latest weight in the weight log */
  kg: number | null;
  activity: Activity;
  goal: Goal;
}

export interface HealthEnergy {
  /** kcal/day, not rounded (the screen rounds in the unit shown) */
  kcal: number;
  /** False while sex, age or weight is missing and the label reference diet (8700 kJ) stands in */
  personal: boolean;
  /** The goal the figure follows: see `hold` for when it is not the one chosen */
  goal: Goal;
  /** True when the deficit was cut short at resting energy needs */
  floored: boolean;
  /**
   * Why the figure is not what the chosen goal would give: 'minor' (under 18: no personal energy target at all),
   * 'height' (a fat-loss target needs the height, to rule out BMI under 18.5) or 'underweight' (BMI under 18.5).
   */
  hold: 'minor' | 'height' | 'underweight' | null;
}

/**
 * Daily energy in health mode. Maintenance is the NRV estimated energy requirement: Schofield BMR for sex, age and
 * current weight × physical activity level. "Lose fat" takes 2500 kJ off, never going below BMR; "build muscle"
 * adds 1500 kJ. Height comes in through BMI: a deficit is applied only once the height shows BMI is 18.5 or more.
 * The equations and the goals are for adults, so nobody under 18 gets a personal figure.
 */
export function healthEnergy(p: HealthPerson): HealthEnergy {
  const reference = { kcal: REFERENCE_ENERGY_KJ / KJ_PER_KCAL, personal: false, goal: 'maintain' as Goal, floored: false };
  if (p.age !== null && p.age < 18) return { ...reference, hold: 'minor' };
  if (!p.sex || !p.age || !p.kg) return { ...reference, hold: null };
  const bmrKj = bmrMj(p.sex, p.age, p.kg) * 1000;
  const maintain = bmrKj * HEALTH_PAL[p.activity];
  const hold = p.goal !== 'lose' ? null : p.heightCm === null ? 'height' : bmi(p.kg, p.heightCm) < BMI_HEALTHY.min ? 'underweight' : null;
  const goal: Goal = hold ? 'maintain' : p.goal;
  let kj = maintain;
  let floored = false;
  if (goal === 'lose') {
    kj = maintain - LOSE_DEFICIT_KJ;
    if (kj < bmrKj) {
      kj = bmrKj;
      floored = true;
    }
  } else if (goal === 'gain') {
    kj = maintain + GAIN_SURPLUS_KJ;
  }
  return { kcal: kj / KJ_PER_KCAL, personal: true, goal, floored, hold };
}

/**
 * Protein in g/day: the RDI per kg of body weight (the reference adult's grams while no weight is logged), raised
 * to 1.6 g/kg with a lose or gain goal, and held to 25% of the energy target, the NRVs' prudent upper level.
 */
function healthProtein(p: HealthPerson, energyKcal: number, goal: Goal): number {
  const over70 = (p.age ?? 30) > 70;
  const rdiOf = (sex: Sex) => {
    const r = PROTEIN_RDI[sex];
    return p.kg ? (over70 ? r.perKgOver70 : r.perKg) * p.kg : over70 ? r.gramsOver70 : r.grams;
  };
  const rdi = p.sex ? rdiOf(p.sex) : Math.max(rdiOf('male'), rdiOf('female'));
  const wanted = goal !== 'maintain' && p.kg ? Math.max(rdi, GOAL_PROTEIN_PER_KG * p.kg) : rdi;
  const cap = (PROTEIN_MAX_ENERGY_SHARE * energyKcal * KJ_PER_KCAL) / KJ_PER_G.protein;
  return Math.round(Math.max(rdi, Math.min(wanted, cap)));
}

/** The NRV for the person's sex and age; while the sex is not known, the higher of the two so neither is short-changed. */
function nrvFor(key: NutrientKey, p: HealthPerson): HealthNrv | null {
  const age = p.age ?? 30;
  if (p.sex) return healthNrv(key, p.sex, age);
  const m = healthNrv(key, 'male', age);
  const f = healthNrv(key, 'female', age);
  if (!m || !f) return m ?? f;
  return m.kind === 'limit' ? m : { ...m, value: Math.max(m.value, f.value) };
}

/** Full display order in health mode: the things to limit sit right after protein and fibre. */
export const HEALTH_ORDER: NutrientKey[] = ['protein', 'fiber', 'satFat', 'sugars', 'sodium', 'calcium', 'iron', 'folate', 'iodine', 'dha', 'vitC', 'vitA', 'vitD', 'caffeine'];

/** Shown first in health mode. Iron for women up to 50 (their RDI is 18 mg), calcium for everyone else. */
export function healthPriority(p: Pick<HealthPerson, 'sex' | 'age'>): NutrientKey[] {
  const iron = p.sex === 'female' && (p.age ?? 30) <= 50;
  return ['protein', 'fiber', iron ? 'iron' : 'calcium', 'satFat', 'sugars', 'sodium'];
}

export function healthTargets(p: HealthPerson, overrides: Partial<Record<NutrientKey, number>>): Target[] {
  const out: Target[] = [];
  const e = healthEnergy(p);
  // Saturated fat, sugars and the protein ceiling follow the energy target in use, typed or calculated.
  const energy = overrides.energy ?? e.kcal;
  const energyKj = energy * KJ_PER_KCAL;
  out.push({ key: 'energy', value: energy, kind: 'target', overridden: overrides.energy !== undefined });
  for (const key of HEALTH_ORDER) {
    let base: (HealthNrv & { reference?: boolean }) | null;
    if (key === 'protein') base = { value: healthProtein(p, energy, e.goal), kind: 'target' };
    else if (key === 'satFat') base = { value: Math.round((SAT_FAT_ENERGY_SHARE * energyKj) / KJ_PER_G.fat), kind: 'limit' };
    else if (key === 'sugars') base = { value: Math.round((SUGARS_REFERENCE_G * energyKj) / REFERENCE_ENERGY_KJ), kind: 'limit', reference: true };
    else base = nrvFor(key, p);
    if (!base) continue;
    const o = overrides[key];
    out.push({ key, value: o ?? base.value, kind: base.kind, upper: base.upper, overridden: o !== undefined, reference: base.reference });
  }
  return out;
}

/** The healthy weight range (BMI 18.5 to 24.9) for a height. */
export function healthyKg(heightCm: number): { min: number; max: number } {
  const m2 = (heightCm / 100) ** 2;
  return { min: BMI_HEALTHY.min * m2, max: BMI_HEALTHY.max * m2 };
}

// ---------------------------------------------------------------------------------------------------
// Fluids: plain water plus every other drink, against the NRV adequate intake for fluids.

export interface FluidTarget {
  /** mL/day */
  ml: number;
  overridden: boolean;
}

/**
 * The daily fluids figure for the mode in use: 2.3 L in pregnancy, 2.6 L for men and 2.1 L for women otherwise
 * (the higher one until the sex is known), unless the user set their own.
 */
export function fluidTarget(s: Pick<Settings, 'mode' | 'profile' | 'fluidOverrides'>): FluidTarget {
  const own = s.fluidOverrides[s.mode];
  if (own !== undefined && own > 0) return { ml: own, overridden: true };
  if (s.mode === 'pregnancy') return { ml: PREGNANCY_FLUIDS_ML, overridden: false };
  const sex = s.profile?.sex;
  return { ml: sex ? FLUIDS_ML[sex] : Math.max(FLUIDS_ML.male, FLUIDS_ML.female), overridden: false };
}

/**
 * Liquids that are measured in mL but not drunk: a hot pot soup base, sauces, dressings. Only for items logged
 * before the analysis answered that question itself (no `drink` flag).
 */
const NOT_DRUNK = /汤底|锅底|底料|火锅|锅$|蘸料|调料|酱油|酱汁|hot ?pot|soup base|broth base|sauce|dressing|gravy|marinade/i;

type Liquid = Pick<FoodItem, 'name' | 'grams' | 'unit' | 'drink'>;

/** Whether a logged item counts as fluid: measured in mL and something that is drunk. */
export function isDrink(i: Liquid): boolean {
  if (i.unit !== 'ml') return false;
  return i.drink ?? !NOT_DRUNK.test(i.name);
}

/** Millilitres of drink among logged foods (water, milk, tea, coffee, juice, a soup served to be drunk). */
export function drinksMl(items: Liquid[]): number {
  let ml = 0;
  for (const i of items) if (isDrink(i) && i.grams > 0) ml += i.grams;
  return Math.round(ml);
}
