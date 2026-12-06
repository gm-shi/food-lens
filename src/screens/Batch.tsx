import { useEffect, useRef, useState } from 'react';
import { analyzeMeal, ApiError, type Analysis, type ApiErrorCode } from '../lib/api';
import { captureTime, prepareImage, type PreparedImage } from '../lib/image';
import { db, localDateKey, type Meal } from '../lib/db';
import { hasSubstance, totals } from '../lib/nutrition';
import { usePlan } from '../lib/hooks';
import { useEnergy } from '../lib/energy';
import { useSettings } from '../lib/settings';
import { dayLabel, timeKey, timeLabel, timestampOf } from '../lib/date';
import { useT } from '../i18n';
import { XIcon } from '../components/Icons';

/** Photos analysed at the same time: enough to feel quick, few enough not to trip a provider's rate limit. */
const CONCURRENCY = 2;

interface Row {
  key: number;
  status: 'waiting' | 'loading' | 'done' | 'notFood' | 'error';
  img?: PreparedImage;
  /** When the photo was taken, if the file says */
  captured: number | null;
  analysis?: Analysis;
  error?: ApiErrorCode | 'image';
}

/**
 * Several photos logged as separate meals: each is analysed by itself and listed as it finishes, and the ones
 * that worked are saved together. A meal goes to the time its photo was taken; when `date` is given (photos
 * added to one day from History) it goes to that day at the photo's time of day.
 */
export default function Batch({ files, date, onClose }: { files: File[]; date?: string; onClose: (saved?: { dates: string[] }) => void }) {
  const t = useT();
  const { lang, passcode } = useSettings();
  const plan = usePlan();
  const energy = useEnergy();
  const [rows, setRows] = useState<Row[]>(() => files.map((_, key) => ({ key, status: 'waiting' as const, captured: null })));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const alive = useRef(true);
  const started = useRef(false);
  const queue = useRef<number[]>(files.map((_, i) => i));
  const dropped = useRef(new Set<number>());
  const active = useRef(0);
  /** The moment the screen opened: "now" for photos that carry no time, so their place in the day does not drift. */
  const opened = useRef(Date.now());
  const ctx = useRef({ lang, passcode, trimester: plan.week === null ? null : plan.trimester });
  ctx.current = { lang, passcode, trimester: plan.week === null ? null : plan.trimester };

  function patch(key: number, p: Partial<Row>) {
    if (alive.current) setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));
  }

  async function work(key: number) {
    patch(key, { status: 'loading', error: undefined });
    let img: PreparedImage;
    try {
      const [prepared, captured] = await Promise.all([prepareImage(files[key]), captureTime(files[key])]);
      img = prepared;
      patch(key, { img, captured });
    } catch {
      patch(key, { status: 'error', error: 'image' });
      return;
    }
    try {
      const c = ctx.current;
      const a = await analyzeMeal({ source: { kind: 'photo', base64: img.base64, mediaType: img.mediaType }, lang: c.lang, note: '', passcode: c.passcode, trimester: c.trimester });
      patch(key, { status: a.is_food && a.items.some(hasSubstance) ? 'done' : 'notFood', analysis: a });
    } catch (e) {
      patch(key, { status: 'error', error: e instanceof ApiError ? e.code : 'server' });
    }
  }

  /** Start workers for whatever is queued, up to the limit. */
  function kick() {
    while (active.current < CONCURRENCY && queue.current.length) {
      active.current++;
      void (async () => {
        try {
          for (let key = queue.current.shift(); key !== undefined && alive.current; key = queue.current.shift()) {
            if (!dropped.current.has(key)) await work(key);
          }
        } finally {
          active.current--;
        }
      })();
    }
  }

  useEffect(() => {
    alive.current = true;
    if (!started.current) {
      started.current = true;
      kick();
    }
    return () => {
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function remove(key: number) {
    dropped.current.add(key);
    setRows((rs) => rs.filter((r) => r.key !== key));
  }

  function retry(key: number) {
    patch(key, { status: 'waiting', error: undefined });
    queue.current.push(key);
    kick();
  }

  /** The day and time a row's meal is logged to. Each photo gets its own millisecond, since backups tell meals apart by timestamp. */
  function whenOf(r: Row): { ts: number; fromPhoto: boolean } {
    const now = Date.now();
    let ts = r.captured ?? opened.current;
    // Moved to the chosen day at the same time of day, seconds and milliseconds included, so two batches added
    // to one day in the same minute still differ.
    if (date && localDateKey(ts) !== date) ts = timestampOf(date, timeKey(ts)) + (ts % 60_000);
    return { ts: Math.min(ts, now) + r.key, fromPhoto: r.captured !== null };
  }

  const ready = rows.filter((r): r is Row & { analysis: Analysis; img: PreparedImage } => r.status === 'done' && !!r.analysis && !!r.img);
  const working = rows.some((r) => r.status === 'waiting' || r.status === 'loading');

  async function save() {
    if (saving || working || ready.length === 0) return;
    setSaving(true);
    setSaveError(false);
    try {
      // No two meals may share a timestamp, in this batch or with what is already in the diary.
      const taken = new Set<number>((await db.meals.orderBy('ts').keys()) as number[]);
      const meals: Omit<Meal, 'id'>[] = ready.map((r) => {
        let { ts } = whenOf(r);
        while (taken.has(ts)) ts++;
        taken.add(ts);
        return { date: localDateKey(ts), ts, thumb: r.img.thumb, summary: r.analysis.summary, note: '', items: r.analysis.items.filter(hasSubstance), warnings: r.analysis.warnings, source: 'photo' as const };
      });
      await db.meals.bulkAdd(meals);
      onClose({ dates: [...new Set(meals.map((m) => m.date))] });
    } catch {
      if (alive.current) {
        setSaveError(true);
        setSaving(false);
      }
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="flex items-center justify-between px-4 py-3">
        <button type="button" onClick={() => onClose()} aria-label={t('analyze.cancel')} className="-ml-2 rounded-full p-2 text-muted">
          <XIcon />
        </button>
        <span className="text-sm text-muted">{rows.length === 1 ? t('batch.titleOne') : t('batch.title', { n: rows.length })}</span>
        <span className="w-9" />
      </header>

      <main className="flex-1 px-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 120px)' }}>
        <p className="text-xs leading-relaxed text-muted">{t('batch.hint')}</p>
        <ul className="mt-3 space-y-2">
          {rows.map((r) => {
            const when = whenOf(r);
            const day = localDateKey(when.ts);
            const title =
              r.status === 'done' && r.analysis
                ? r.analysis.summary || r.analysis.items.map((i) => i.name).join('、')
                : r.status === 'notFood'
                  ? t('batch.notFood')
                  : r.status === 'error'
                    ? r.error === 'image' || r.error === 'passcode' || r.error === 'network' || r.error === 'rate_limited' || r.error === 'config'
                      ? t(`error.${r.error}`)
                      : t('batch.failed')
                    : r.status === 'loading'
                      ? t('batch.loading')
                      : t('batch.waiting');
            return (
              <li key={r.key} className="flex items-center gap-3 rounded-2xl bg-card p-3">
                {r.img ? <img src={r.img.thumb} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" /> : <div className="h-14 w-14 shrink-0 rounded-xl bg-line" />}
                <div className="min-w-0 flex-1">
                  <p className={`truncate ${r.status === 'done' ? 'font-medium' : r.status === 'error' ? 'text-warn' : 'text-muted'}`}>{title}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {r.status === 'error' ? (
                      // A file that will not open fails the same way every time: only the remove button is offered.
                      r.error !== 'image' && (
                        <button type="button" onClick={() => retry(r.key)} className="text-accent underline">
                          {t('analyze.retry')}
                        </button>
                      )
                    ) : r.img ? (
                      <span className="tabular-nums">
                        {day !== localDateKey() ? `${dayLabel(day, lang)} ` : ''}
                        {timeLabel(when.ts, lang)}
                        {!when.fromPhoto && day === localDateKey() && ` · ${t('batch.now')}`}
                      </span>
                    ) : null}
                  </p>
                </div>
                {r.status === 'done' && r.analysis && (
                  <p className="shrink-0 tabular-nums">
                    {energy.fmt(totals(r.analysis.items).energy)} <span className="text-xs text-muted">{t(energy.labelKey)}</span>
                  </p>
                )}
                {r.status === 'loading' && <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line border-t-accent" />}
                <button type="button" aria-label={t('batch.remove')} onClick={() => remove(r.key)} className="-mr-1 shrink-0 p-2 text-muted">
                  <XIcon width={16} height={16} />
                </button>
              </li>
            );
          })}
        </ul>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-bg/90 backdrop-blur" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto max-w-md">
          {saveError && <p className="px-4 pt-3 text-center text-sm text-warn">{t('error.save')}</p>}
          <div className="flex gap-3 p-4">
            <button type="button" onClick={() => onClose()} className="flex-1 rounded-full border border-line py-3 font-medium">
              {t('analyze.cancel')}
            </button>
            <button type="button" onClick={() => void save()} disabled={working || saving || ready.length === 0} className="flex-[2] rounded-full bg-accent py-3 font-medium text-on-accent disabled:opacity-40">
              {working ? t('batch.loading') : ready.length === 0 ? t('batch.nothing') : ready.length === 1 ? t('batch.saveOne') : t('batch.save', { n: ready.length })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
