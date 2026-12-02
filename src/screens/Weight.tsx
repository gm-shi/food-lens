import { useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, localDateKey, type WeightEntry } from '../lib/db';
import { usePlan } from '../lib/hooks';
import { expectedGain, gainBand, pregnancyWeekExact } from '../lib/targets';
import { useSettings } from '../lib/settings';
import { dayLabel } from '../lib/date';
import { useT, type Lang } from '../i18n';
import { TrashIcon } from '../components/Icons';

const W = 320;
const H = 180;
const PAD = { l: 30, r: 10, t: 10, b: 22 };
const DAY = 86_400_000;

/** One weight log for both modes; the mode decides what it is compared with. */
export default function Weight() {
  const { mode } = useSettings();
  return mode === 'health' ? <HealthWeight /> : <PregnancyWeight />;
}

function useWeightLog() {
  const entries = useLiveQuery(() => db.weights.orderBy('ts').toArray(), []) ?? [];
  const today = localDateKey();
  const todayEntry = entries.find((e) => e.date === today);
  const [input, setInput] = useState('');

  async function save() {
    const kg = Math.round(Number(input) * 10) / 10;
    if (!Number.isFinite(kg) || kg <= 0) return;
    if (todayEntry) await db.weights.update(todayEntry.id, { kg, ts: Date.now() });
    else await db.weights.add({ date: today, ts: Date.now(), kg });
    setInput('');
  }

  return { entries, todayEntry, input, setInput, save };
}

function EntryCard({ log, placeholder, children }: { log: ReturnType<typeof useWeightLog>; placeholder: string; children?: ReactNode }) {
  const t = useT();
  return (
    <section className="mt-4 rounded-3xl bg-card p-5">
      <p className="text-sm text-muted">{t('weight.today')}</p>
      <div className="mt-2 flex items-center gap-3">
        <div className="flex flex-1 items-baseline gap-1 rounded-2xl bg-bg px-4">
          <input
            type="number"
            inputMode="decimal"
            step={0.1}
            min={0}
            placeholder={log.todayEntry ? String(log.todayEntry.kg) : placeholder}
            value={log.input}
            onChange={(e) => log.setInput(e.target.value)}
            className="w-full bg-transparent py-3 text-xl tabular-nums outline-none placeholder:text-muted"
          />
          <span className="text-sm text-muted">kg</span>
        </div>
        <button type="button" onClick={() => void log.save()} disabled={!log.input} className="rounded-full bg-accent px-5 py-3 font-medium text-on-accent disabled:opacity-40">
          {t('weight.save')}
        </button>
      </div>
      {children}
    </section>
  );
}

function EntryList({ entries, lang }: { entries: WeightEntry[]; lang: Lang }) {
  const t = useT();
  if (entries.length === 0) return null;
  return (
    <section className="mt-4 divide-y divide-line rounded-3xl bg-card">
      {entries
        .slice()
        .reverse()
        .slice(0, 30)
        .map((e) => (
          <div key={e.id} className="flex items-center justify-between px-5 py-3 text-sm">
            <span className="text-muted">{dayLabel(e.date, lang)}</span>
            <span className="flex items-center gap-3 tabular-nums">
              {e.kg} kg
              <button type="button" aria-label={t('weight.delete')} onClick={() => void db.weights.delete(e.id)} className="p-1 text-muted">
                <TrashIcon width={16} height={16} />
              </button>
            </span>
          </div>
        ))}
    </section>
  );
}

const shell = { paddingTop: 'calc(env(safe-area-inset-top) + 24px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 112px)' };

function PregnancyWeight() {
  const t = useT();
  const { lang } = useSettings();
  const plan = usePlan();
  const log = useWeightLog();
  const { entries } = log;
  const profile = plan.profile && plan.week !== null && plan.profile.prePregnancyKg > 0 && plan.profile.heightCm > 0 ? plan.profile : null;

  // Chart data: gain (kg) by pregnancy week
  const band = profile ? gainBand(profile) : null;
  const maxWeek = 40;
  const points = profile
    ? entries
        .map((e) => ({ e, week: pregnancyWeekExact(profile.dueDate, e.ts), gain: e.kg - profile.prePregnancyKg }))
        .filter((p): p is { e: (typeof entries)[number]; week: number; gain: number } => p.week !== null)
        .map((p) => ({ ...p, week: Math.min(maxWeek, Math.max(0, p.week)) }))
    : [];
  const yMin = Math.min(-1, ...points.map((p) => p.gain)) - 0.5;
  const yMax = Math.max(band ? band.totalMax : 0, ...points.map((p) => p.gain)) + 1;
  const x = (week: number) => PAD.l + ((W - PAD.l - PAD.r) * week) / maxWeek;
  const y = (gain: number) => PAD.t + ((H - PAD.t - PAD.b) * (yMax - gain)) / (yMax - yMin);
  const bandPath = profile
    ? (() => {
        const weeks = Array.from({ length: maxWeek + 1 }, (_, i) => i);
        const top = weeks.map((w) => `${x(w).toFixed(1)},${y(expectedGain(profile, w).max).toFixed(1)}`);
        const bottom = weeks
          .slice()
          .reverse()
          .map((w) => `${x(w).toFixed(1)},${y(expectedGain(profile, w).min).toFixed(1)}`);
        return `M${top.join(' L')} L${bottom.join(' L')} Z`;
      })()
    : '';
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.week).toFixed(1)},${y(p.gain).toFixed(1)}`).join(' ');

  return (
    <div className="px-5" style={shell}>
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold">{t('tab.weight')}</h1>
        {profile && <p className="text-sm font-medium text-accent">{t('today.week', { w: plan.week! })}</p>}
      </div>

      <EntryCard log={log} placeholder={profile ? String(profile.prePregnancyKg) : '60'}>
        {profile && band && (
          <p className="mt-3 text-xs text-muted">
            {t('weight.pre', { kg: profile.prePregnancyKg })} · {t('weight.total', { min: band.totalMin, max: band.totalMax })}
          </p>
        )}
      </EntryCard>

      <section className="mt-4 rounded-3xl bg-card p-5">
        <h2 className="font-medium">{t('weight.chart')}</h2>
        {!profile ? (
          <p className="mt-2 text-sm text-muted">{t('weight.noProfile')}</p>
        ) : points.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{t('weight.empty')}</p>
        ) : (
          <>
            <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={t('weight.chart')}>
              <path d={bandPath} className="fill-accent/15" />
              {[0, 10, 20, 30, 40].map((w) => (
                <g key={w}>
                  <line x1={x(w)} x2={x(w)} y1={PAD.t} y2={H - PAD.b} className="stroke-line" strokeWidth={0.5} />
                  <text x={x(w)} y={H - 6} textAnchor="middle" className="fill-muted" fontSize={12}>
                    {w}
                  </text>
                </g>
              ))}
              {[0, 5, 10, 15].filter((g) => g <= yMax && g >= yMin).map((g) => (
                <text key={g} x={PAD.l - 6} y={y(g) + 4} textAnchor="end" className="fill-muted" fontSize={12}>
                  {g > 0 ? `+${g}` : g}
                </text>
              ))}
              <line x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} className="stroke-muted" strokeWidth={0.5} strokeDasharray="3 3" />
              <path d={linePath} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              {points.map((p) => (
                <circle key={p.e.id} cx={x(p.week)} cy={y(p.gain)} r={3} className="fill-accent" />
              ))}
            </svg>
            <p className="mt-1 text-xs text-muted">{t('weight.band')}</p>
          </>
        )}
      </section>

      <EntryList entries={entries} lang={lang} />
    </div>
  );
}

/** A tick step (1, 2 or 5 times a power of ten) that gives at most five labels across `span` kilograms. */
function kgStep(span: number): number {
  const base = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(span, 1) / 5)));
  return [1, 2, 5, 10].map((m) => m * base).find((s) => span / s <= 5) ?? 10 * base;
}

function HealthWeight() {
  const t = useT();
  const { lang } = useSettings();
  const plan = usePlan();
  const log = useWeightLog();
  const { entries } = log;
  const health = plan.health;
  const healthy = health?.healthyKg ?? null;

  // Chart: weight (kg) over time, with the healthy range for the height behind it where it is in view.
  let lo = Math.min(...entries.map((e) => e.kg));
  let hi = Math.max(...entries.map((e) => e.kg));
  // Bring the nearer edge of the healthy range into view when it is not far off, so the line has something to be read against.
  if (healthy && entries.length > 0) {
    if (lo > healthy.max && lo - healthy.max <= 10) lo = healthy.max - 1;
    if (hi < healthy.min && healthy.min - hi <= 10) hi = healthy.min + 1;
  }
  const yMin = lo - 1.5;
  const yMax = hi + 1.5;
  const first = entries[0]?.ts ?? Date.now();
  const tMin = first;
  // At least four weeks across, so a few early entries do not stretch into a steep line.
  const tMax = Math.max(Date.now(), first + 28 * DAY);
  const x = (ts: number) => PAD.l + ((W - PAD.l - PAD.r) * (Math.min(tMax, Math.max(tMin, ts)) - tMin)) / (tMax - tMin);
  const y = (kg: number) => PAD.t + ((H - PAD.t - PAD.b) * (yMax - kg)) / (yMax - yMin);
  const bandTop = healthy ? Math.min(healthy.max, yMax) : 0;
  const bandBottom = healthy ? Math.max(healthy.min, yMin) : 0;
  const bandShown = healthy !== null && bandTop > bandBottom;
  const step = kgStep(yMax - yMin);
  const ticks: number[] = [];
  for (let v = Math.ceil(yMin / step) * step; v <= yMax; v += step) ticks.push(v);
  const dateTicks = [tMin, (tMin + tMax) / 2, tMax];
  const linePath = entries.map((e, i) => `${i === 0 ? 'M' : 'L'}${x(e.ts).toFixed(1)},${y(e.kg).toFixed(1)}`).join(' ');
  const shortDate = (ts: number) => new Date(ts).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-AU', { month: 'numeric', day: 'numeric' });

  return (
    <div className="px-5" style={shell}>
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold">{t('tab.weight')}</h1>
        {health && health.bmi !== null && <p className="text-sm font-medium tabular-nums text-accent">{t('weight.bmi', { bmi: health.bmi.toFixed(1) })}</p>}
      </div>

      <EntryCard log={log} placeholder="65">
        <p className="mt-3 text-xs tabular-nums text-muted">{health && health.heightCm !== null && healthy ? t('weight.healthy', { cm: health.heightCm, min: healthy.min.toFixed(1), max: healthy.max.toFixed(1) }) : t('weight.noProfileHealth')}</p>
      </EntryCard>

      <section className="mt-4 rounded-3xl bg-card p-5">
        <h2 className="font-medium">{t('weight.chartHealth')}</h2>
        {entries.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{t('weight.empty')}</p>
        ) : (
          <>
            <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={t('weight.chartHealth')}>
              {bandShown && <rect x={PAD.l} width={W - PAD.l - PAD.r} y={y(bandTop)} height={y(bandBottom) - y(bandTop)} className="fill-accent/15" />}
              {dateTicks.map((ts, i) => (
                <g key={i}>
                  <line x1={x(ts)} x2={x(ts)} y1={PAD.t} y2={H - PAD.b} className="stroke-line" strokeWidth={0.5} />
                  <text x={x(ts)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} className="fill-muted" fontSize={12}>
                    {shortDate(ts)}
                  </text>
                </g>
              ))}
              {ticks.map((v) => (
                <text key={v} x={PAD.l - 6} y={y(v) + 4} textAnchor="end" className="fill-muted" fontSize={12}>
                  {v}
                </text>
              ))}
              <path d={linePath} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              {entries.map((e) => (
                <circle key={e.id} cx={x(e.ts)} cy={y(e.kg)} r={3} className="fill-accent" />
              ))}
            </svg>
            {bandShown && <p className="mt-1 text-xs leading-relaxed text-muted">{t('weight.bandHealth')}</p>}
          </>
        )}
      </section>

      <EntryList entries={entries} lang={lang} />
    </div>
  );
}
