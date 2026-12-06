import { useLiveQuery } from 'dexie-react-hooks';
import { db, localDateKey, type Meal, type Mood, type Note, type Supplement, type WaterEntry } from './db';
import { totals } from './nutrition';
import { lacksLaterNutrients, NUTRIENT_KEYS, zeroNutrients, type NutrientKey, type Nutrients } from './nutrients';
import { useSettings, type Goal, type Mode, type Profile, type Settings } from './settings';
import {
  bmi,
  DISPLAY_ORDER,
  drinksMl,
  fluidTarget,
  HEALTH_ORDER,
  healthEnergy,
  healthPriority,
  healthTargets,
  healthyKg,
  pregnancyWeek,
  PRIORITY,
  targetsFor,
  trimesterOf,
  type FluidTarget,
  type HealthPerson,
  type Target,
  type Trimester,
} from './targets';

/** Health mode: the person the targets are worked out for, and what came of it. */
export interface HealthView extends HealthPerson {
  /** From the latest logged weight and the height, when both are known */
  bmi: number | null;
  /** The goal the targets follow: "lose" is not applied under BMI 18.5 */
  appliedGoal: Goal;
  /** The energy target comes from the person's own sex, age and weight rather than the reference diet */
  personal: boolean;
  /** The "lose" deficit was cut short at resting energy needs */
  floored: boolean;
  /** Why the targets do not follow the chosen goal, if they do not (see HealthEnergy.hold) */
  hold: 'minor' | 'height' | 'underweight' | null;
  /** Healthy weight range for the height */
  healthyKg: { min: number; max: number } | null;
}

/** Everything the screens need to know about targets, in whichever mode the phone is in. */
export interface Plan {
  mode: Mode;
  profile: Profile | null;
  /** Pregnancy mode: completed weeks, or null when no valid due date. Always null in health mode. */
  week: number | null;
  /** Pregnancy mode only (health mode carries a placeholder) */
  trimester: Trimester;
  /** Health mode only */
  health: HealthView | null;
  targets: Target[];
  targetOf: (key: Target['key']) => Target | undefined;
  /** The nutrients shown first, and the full list in display order */
  priority: NutrientKey[];
  order: NutrientKey[];
  /** Daily fluids (water and every other drink) to aim for */
  fluid: FluidTarget;
}

/**
 * Targets as they stand at a moment (`at` defaults to now; pass a past day to look back at an earlier trimester).
 * Health mode works from the latest logged weight, passed in as `latestKg`.
 */
export function planFor(s: Settings, at: number = Date.now(), latestKg: number | null = null): Plan {
  if (s.mode === 'health') {
    const p = s.profile;
    const person: HealthPerson = {
      sex: p?.sex ?? null,
      age: p && p.age > 0 ? p.age : null,
      heightCm: p && p.heightCm > 0 ? p.heightCm : null,
      kg: latestKg !== null && latestKg > 0 ? latestKg : null,
      activity: p?.activity ?? 'moderate',
      goal: s.goal,
    };
    const e = healthEnergy(person);
    const targets = healthTargets(person, s.healthOverrides);
    const health: HealthView = {
      ...person,
      bmi: person.kg !== null && person.heightCm !== null ? bmi(person.kg, person.heightCm) : null,
      appliedGoal: e.goal,
      personal: e.personal,
      floored: e.floored,
      hold: e.hold,
      healthyKg: person.heightCm !== null ? healthyKg(person.heightCm) : null,
    };
    return { mode: 'health', profile: p, week: null, trimester: 2, health, targets, targetOf: (key) => targets.find((t) => t.key === key), priority: healthPriority(person), order: HEALTH_ORDER, fluid: fluidTarget(s) };
  }
  const week = s.profile ? pregnancyWeek(s.profile.dueDate, at) : null;
  const trimester: Trimester = week === null ? 2 : trimesterOf(week);
  const profileOk = s.profile && s.profile.heightCm > 0 && s.profile.prePregnancyKg > 0 && s.profile.age > 0 ? s.profile : null;
  const targets = targetsFor(profileOk, s.overrides, trimester);
  return { mode: 'pregnancy', profile: s.profile, week, trimester, health: null, targets, targetOf: (key) => targets.find((t) => t.key === key), priority: PRIORITY[trimester], order: DISPLAY_ORDER, fluid: fluidTarget(s) };
}

/** The latest weight read so far, kept between mounts so a screen does not start from "no weight" each time it opens. */
let knownKg: number | null = null;
let kgLoaded = false;

/** The latest weight in the log, or null when there is none (or the very first read has not come back yet). */
export function useLatestKg(): number | null {
  const w = useLiveQuery(async () => (await db.weights.orderBy('ts').last()) ?? null, []);
  if (w !== undefined) {
    knownKg = w ? w.kg : null;
    kgLoaded = true;
  }
  return knownKg;
}

/** False only until the weight log has been read once; a missing weight before then is not yet a fact. */
export function latestKgLoaded(): boolean {
  return kgLoaded;
}

export function usePlan(): Plan {
  const s = useSettings();
  const kg = useLatestKg();
  return planFor(s, Date.now(), kg);
}

export interface Day {
  meals: Meal[];
  supplements: Supplement[];
  takenIds: Set<number>;
  totals: Nutrients;
  warnings: string[];
  /** Some of the day's items were logged before saturated fat, sugars and sodium were estimated, so those three totals fall short */
  partial: boolean;
  /** The day's fluids in mL: water added with the water button, drinks among the logged foods, and both together */
  fluids: Fluids;
  /** The day's water-button entries, oldest first */
  waters: WaterEntry[];
}

export interface Fluids {
  water: number;
  drinks: number;
  total: number;
}

/**
 * The first day with a water-button entry, or null while the water log has never been used. Fluids are only
 * summed up and passed on from that day: before it, a day's drinks were not being recorded as such, and a
 * low figure would say nothing about how much was drunk.
 */
export function useWaterStart(): string | null {
  const first = useLiveQuery(() => db.waters.orderBy('date').first(), []);
  return first?.date ?? null;
}

/** Add one drink of plain water to a day. */
export async function addWater(date: string, ml: number): Promise<void> {
  if (!(ml > 0)) return;
  await db.waters.add({ date, ts: Date.now(), ml: Math.round(ml) });
}

/** Take back the most recent water entry of a day. */
export async function undoWater(date: string): Promise<void> {
  const last = (await db.waters.where('date').equals(date).sortBy('ts')).pop();
  if (last) await db.waters.delete(last.id);
}

export function useDay(date: string): Day {
  const meals = useLiveQuery(() => db.meals.where('date').equals(date).sortBy('ts'), [date]) ?? [];
  const supplements = useLiveQuery(() => db.supplements.filter((s) => s.enabled).toArray(), []) ?? [];
  const logs = useLiveQuery(() => db.supplementLogs.where('date').equals(date).toArray(), [date]) ?? [];
  const takenIds = new Set(logs.map((l) => l.supplementId));
  const taken = supplements.filter((s) => takenIds.has(s.id));
  const warnings = [...new Set(meals.flatMap((m) => m.warnings ?? []))];
  const waters = useLiveQuery(() => db.waters.where('date').equals(date).sortBy('ts'), [date]) ?? [];
  const items = meals.flatMap((m) => m.items);
  const water = waters.reduce((a, w) => a + w.ml, 0);
  const drinks = drinksMl(items);
  return { meals, supplements, takenIds, totals: totals(items, taken), warnings, partial: items.some(lacksLaterNutrients), fluids: { water, drinks, total: water + drinks }, waters };
}

/** The day's notes, oldest first. */
export function useDayNotes(date: string): Note[] {
  return useLiveQuery(() => db.notes.where('date').equals(date).sortBy('ts'), [date]) ?? [];
}

export async function addNote(date: string, mood: Mood, text = ''): Promise<number> {
  return db.notes.add({ date, ts: Date.now(), mood, text });
}

export async function updateNote(id: number, patch: { mood?: Mood; text?: string }): Promise<void> {
  await db.notes.update(id, patch);
}

export async function deleteNote(id: number): Promise<void> {
  await db.notes.delete(id);
}

/**
 * Average daily intake over the days in the last 7 that have at least one meal logged.
 * With `excludeToday`, the window is the 7 days before today (today is usually only partly logged).
 */
export function useWeekAverage(excludeToday = false): { avg: Nutrients; loggedDays: number; partial: boolean } {
  const meals = useLiveQuery(() => db.meals.where('ts').above(Date.now() - 9 * 86_400_000).toArray(), []) ?? [];
  const supplements = useLiveQuery(() => db.supplements.toArray(), []) ?? [];
  const logs = useLiveQuery(() => db.supplementLogs.toArray(), []) ?? [];
  const weekKeys = Array.from({ length: 7 }, (_, i) => localDateKey(Date.now() - (i + (excludeToday ? 1 : 0)) * 86_400_000));
  const byDay = new Map<string, Meal[]>();
  for (const m of meals) byDay.set(m.date, [...(byDay.get(m.date) ?? []), m]);
  const logged = weekKeys.filter((d) => byDay.has(d));
  const suppById = new Map(supplements.map((s) => [s.id, s]));
  const avg = zeroNutrients();
  let partial = false;
  for (const d of logged) {
    const ids = new Set(logs.filter((l) => l.date === d).map((l) => l.supplementId));
    const taken = [...ids].map((id) => suppById.get(id)).filter((s): s is Supplement => !!s);
    const items = (byDay.get(d) ?? []).flatMap((m) => m.items);
    const tot = totals(items, taken);
    for (const k of NUTRIENT_KEYS) avg[k] += tot[k] / logged.length;
    if (items.some(lacksLaterNutrients)) partial = true;
  }
  return { avg, loggedDays: logged.length, partial };
}

export async function setSupplementTaken(date: string, supplementId: number, taken: boolean): Promise<void> {
  await db.transaction('rw', db.supplementLogs, async () => {
    const q = db.supplementLogs.where('[date+supplementId]').equals([date, supplementId]);
    if (taken) {
      if (!(await q.first())) await db.supplementLogs.add({ date, supplementId });
    } else {
      await q.delete();
    }
  });
}
