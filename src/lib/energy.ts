import { energyUnitOf, useSettings, type EnergyUnit } from './settings';

/**
 * Energy is stored in kcal everywhere (meals, targets, overrides) and only converted for display,
 * so switching the unit never touches saved data. 1 kcal = 4.184 kJ (the thermochemical calorie, which the
 * Worker's prompts and the pregnancy formula's 239 kcal per MJ already use; the NRVs round it to 4.18).
 */
export const KJ_PER_KCAL = 4.184;

/** A kcal amount in the unit shown. */
export function energyIn(unit: EnergyUnit, kcal: number): number {
  return unit === 'kJ' ? kcal * KJ_PER_KCAL : kcal;
}

/** A number typed in the unit shown, back in kcal. */
export function energyToKcal(unit: EnergyUnit, shown: number): number {
  return unit === 'kJ' ? shown / KJ_PER_KCAL : shown;
}

export function fmtEnergy(unit: EnergyUnit, kcal: number): string {
  return String(Math.round(energyIn(unit, kcal)));
}

/**
 * A daily energy target as shown: a calculated one is rounded to a tidy step in the unit shown
 * (10 kcal or 50 kJ), a value the user typed is shown as typed.
 */
export function energyTargetIn(unit: EnergyUnit, target: { value: number; overridden: boolean }): number {
  const v = energyIn(unit, target.value);
  if (target.overridden) return Math.round(v);
  const step = unit === 'kJ' ? 50 : 10;
  return Math.round(v / step) * step;
}

export interface EnergyDisplay {
  unit: EnergyUnit;
  /** i18n key of the unit's label */
  labelKey: 'unit.kcal' | 'unit.kJ';
  /** Whole number in the unit shown */
  fmt: (kcal: number) => string;
  target: (target: { value: number; overridden: boolean }) => number;
}

export function useEnergy(): EnergyDisplay {
  const unit = energyUnitOf(useSettings());
  return { unit, labelKey: `unit.${unit}`, fmt: (kcal) => fmtEnergy(unit, kcal), target: (t) => energyTargetIn(unit, t) };
}
