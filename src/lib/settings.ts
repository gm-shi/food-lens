import { useSyncExternalStore } from 'react';
import type { Lang } from '../i18n';
import type { NutrientKey } from './nutrients';

/**
 * Physical activity level as stored. The names predate the labels: on screen they read as NHMRC words them,
 * low = sedentary (PAL 1.4), moderate = light (1.6), high = moderate (1.8), intense = heavy (2.0). The stored
 * names stay as they are so saved profiles keep their level. 'intense' is offered in health mode only;
 * pregnancy mode reads it as 'high'.
 */
export type Activity = 'low' | 'moderate' | 'high' | 'intense';

/**
 * What the app is used for on this phone. The diary itself (meals, weights, supplements, notes) is one and the
 * same in both; the mode only decides which targets, hints and suggestions are shown.
 */
export type Mode = 'pregnancy' | 'health';
export const MODES: readonly Mode[] = ['pregnancy', 'health'];
export type Sex = 'female' | 'male';
/** Health mode: what the daily energy target aims at. */
export type Goal = 'lose' | 'maintain' | 'gain';
export const GOALS: readonly Goal[] = ['lose', 'maintain', 'gain'];
export type EnergyUnit = 'kcal' | 'kJ';

/** Which API the Worker asks on this phone's behalf: DeepSeek, Claude (anthropic) or GPT-6.1 Sol (openai). */
export type Provider = 'deepseek' | 'anthropic' | 'openai';
/** In the order the picker shows them; the first is the default. */
export const PROVIDERS: readonly Provider[] = ['deepseek', 'anthropic', 'openai'];
export const DEFAULT_PROVIDER: Provider = PROVIDERS[0];

export function isProvider(v: unknown): v is Provider {
  return typeof v === 'string' && (PROVIDERS as readonly string[]).includes(v);
}

export interface Profile {
  /** ISO date YYYY-MM-DD; empty when never pregnant-mode */
  dueDate: string;
  age: number;
  heightCm: number;
  /** Pregnancy mode only. Health mode reads the current weight from the weight log instead. */
  prePregnancyKg: number;
  activity: Activity;
  /** Health mode only; absent until chosen */
  sex?: Sex;
}

export const EMPTY_PROFILE: Profile = { dueDate: '', age: 0, heightCm: 0, prePregnancyKg: 0, activity: 'moderate' };

export interface Gdm {
  enabled: boolean;
  /** grams of carbohydrate per main meal */
  mainCarbs: number;
  /** grams of carbohydrate per snack */
  snackCarbs: number;
}

/**
 * Starting points only; the dietitian's numbers replace them. NDSS carbohydrate-counting guidance
 * (NDSSFS005 v6, 2023) gives 30-45 g (2-3 × 15 g exchanges) per main meal and 15-30 g per snack for women;
 * the NDSS gestational-diabetes booklet (v11, 2025) defers the exact amount to the dietitian.
 */
export const GDM_DEFAULTS: Gdm = { enabled: false, mainCarbs: 45, snackCarbs: 20 };

/** Effective carbohydrate limit: a cleared or zero field falls back to the default. */
export function gdmLimit(g: Gdm, kind: 'main' | 'snack'): number {
  const v = kind === 'snack' ? g.snackCarbs : g.mainCarbs;
  return v > 0 ? v : kind === 'snack' ? GDM_DEFAULTS.snackCarbs : GDM_DEFAULTS.mainCarbs;
}

export interface Settings {
  lang: Lang;
  /** Sent as `provider` with every Worker request */
  provider: Provider;
  passcode: string;
  onboarded: boolean;
  profile: Profile | null;
  /** Per-nutrient daily target overrides (doctor's advice) in pregnancy mode */
  overrides: Partial<Record<NutrientKey, number>>;
  gdm: Gdm;
  mode: Mode;
  goal: Goal;
  /** null follows the mode (kJ in health mode, kcal in pregnancy mode) until the user picks one */
  energyUnit: EnergyUnit | null;
  /** Per-nutrient daily target overrides in health mode, kept apart so a pregnancy dose never carries over */
  healthOverrides: Partial<Record<NutrientKey, number>>;
  /** Daily fluids target in mL when the user (or their doctor) set their own, one per mode */
  fluidOverrides: Partial<Record<Mode, number>>;
}

/** The unit energy is shown in. Meals always store kcal. */
export function energyUnitOf(s: Pick<Settings, 'energyUnit' | 'mode'>): EnergyUnit {
  return s.energyUnit ?? (s.mode === 'health' ? 'kJ' : 'kcal');
}

/** The target overrides that belong to the mode in use. */
export function overridesOf(s: Pick<Settings, 'mode' | 'overrides' | 'healthOverrides'>): Partial<Record<NutrientKey, number>> {
  return s.mode === 'health' ? s.healthOverrides : s.overrides;
}

/** Gestational-diabetes carbohydrate limits apply in pregnancy mode only. */
export function gdmActive(s: Pick<Settings, 'mode' | 'gdm'>): boolean {
  return s.mode === 'pregnancy' && s.gdm.enabled;
}

const KEY = 'food-lens:settings';

function defaults(): Settings {
  const zh = typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh');
  return {
    lang: zh ? 'zh' : 'en',
    provider: DEFAULT_PROVIDER,
    passcode: '',
    onboarded: false,
    profile: null,
    overrides: {},
    gdm: { ...GDM_DEFAULTS },
    // A phone set up before health mode existed has no `mode` saved and stays a pregnancy diary.
    mode: 'pregnancy',
    goal: 'maintain',
    energyUnit: null,
    healthOverrides: {},
    fluidOverrides: {},
  };
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    // v1 stored a single calorie `target`; it is dropped, the profile now derives energy.
    const { target: _legacy, ...saved } = JSON.parse(raw) as Partial<Settings> & { target?: number };
    const g = { ...GDM_DEFAULTS, ...(saved.gdm ?? {}) };
    const s: Settings = {
      ...defaults(),
      ...saved,
      overrides: { ...(saved.overrides ?? {}) },
      healthOverrides: { ...(saved.healthOverrides ?? {}) },
      fluidOverrides: { ...(saved.fluidOverrides ?? {}) },
      gdm: { ...g, mainCarbs: g.mainCarbs || GDM_DEFAULTS.mainCarbs, snackCarbs: g.snackCarbs || GDM_DEFAULTS.snackCarbs },
    };
    if (s.profile && (typeof s.profile.dueDate !== 'string' || !Number.isFinite(s.profile.heightCm))) s.profile = null;
    if (s.profile && s.profile.sex !== 'female' && s.profile.sex !== 'male') delete s.profile.sex;
    if (!isProvider(s.provider)) s.provider = DEFAULT_PROVIDER;
    if (s.mode !== 'health') s.mode = 'pregnancy';
    if (!(GOALS as readonly string[]).includes(s.goal)) s.goal = 'maintain';
    if (s.energyUnit !== 'kcal' && s.energyUnit !== 'kJ') s.energyUnit = null;
    return s;
  } catch {
    return defaults();
  }
}

let current: Settings = load();
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  return current;
}

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* storage unavailable: keep in memory */
  }
  listeners.forEach((l) => l());
}

/** Set or clear a target override for the mode in use. */
export function setOverride(key: NutrientKey, value: number | undefined): void {
  const overrides = { ...overridesOf(current) };
  if (value === undefined || !Number.isFinite(value)) delete overrides[key];
  else overrides[key] = value;
  updateSettings(current.mode === 'health' ? { healthOverrides: overrides } : { overrides });
}

/** Set or clear the daily fluids target for the mode in use. */
export function setFluidOverride(value: number | undefined): void {
  const fluidOverrides = { ...current.fluidOverrides };
  if (value === undefined || !Number.isFinite(value) || value <= 0) delete fluidOverrides[current.mode];
  else fluidOverrides[current.mode] = Math.round(value);
  updateSettings({ fluidOverrides });
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Collapsible groups on the Settings screen. */
export type SettingsSection = 'profile' | 'targets' | 'supps';
const openSections = new Map<SettingsSection, boolean>();

/** Whether the user opened or closed a Settings section by hand this session; undefined if untouched. Not persisted. */
export function isSectionOpen(id: SettingsSection): boolean | undefined {
  return openSections.get(id);
}

export function setSectionOpen(id: SettingsSection, open: boolean): void {
  openSections.set(id, open);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings, getSettings);
}
