import { useState } from 'react';
import { db, localDateKey } from '../lib/db';
import { GOALS, updateSettings, useSettings, type Activity, type Goal, type Mode, type Profile, type Sex } from '../lib/settings';
import { useT, type Lang } from '../i18n';

function isIosBrowserTab(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
  return ios && !standalone;
}

export default function Onboarding() {
  const t = useT();
  const s = useSettings();
  const [step, setStep] = useState<1 | 2>(1);
  const [passcode, setPasscode] = useState('');
  const [mode, setMode] = useState<Mode | null>(null);
  const [dueDate, setDueDate] = useState('');
  const [sex, setSex] = useState<Sex | null>(null);
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [preKg, setPreKg] = useState('');
  const [nowKg, setNowKg] = useState('');
  const [activity, setActivity] = useState<Activity>('moderate');
  const [goal, setGoal] = useState<Goal>('maintain');

  const basics = Number(age) > 0 && Number(height) > 0;
  const profileValid = mode === 'health' ? basics && sex !== null && Number(nowKg) > 0 : mode === 'pregnancy' ? basics && Number.isFinite(Date.parse(dueDate)) && Number(preKg) > 0 : false;

  function pickMode(m: Mode) {
    setMode(m);
    // The top level ('intense', PAL 2.0) is offered in health mode only.
    if (m === 'pregnancy' && activity === 'intense') setActivity('high');
  }

  async function finish(withProfile: boolean) {
    if (!mode) return;
    // Ask the browser not to evict our data under storage pressure (user gesture required).
    void navigator.storage?.persist?.().catch(() => false);
    let profile: Profile | null = null;
    if (withProfile && profileValid) {
      const shared = { age: Math.round(Number(age)), heightCm: Math.round(Number(height)), activity };
      profile = mode === 'health' ? { ...shared, dueDate: '', prePregnancyKg: 0, sex: sex ?? undefined } : { ...shared, dueDate, prePregnancyKg: Math.round(Number(preKg) * 10) / 10 };
    }
    try {
      const kg = Math.round(Number(nowKg) * 10) / 10;
      if (withProfile && Number.isFinite(kg) && kg > 0 && !(await db.weights.where('date').equals(localDateKey()).first())) {
        await db.weights.add({ date: localDateKey(), ts: Date.now(), kg });
      }
    } catch {
      /* storage problems are surfaced later by the screens */
    }
    updateSettings({ passcode: passcode.trim(), mode, goal: mode === 'health' && withProfile ? goal : 'maintain', profile, onboarded: true });
  }

  const field = 'mt-1 w-full rounded-2xl bg-card px-4 py-3 outline-none placeholder:text-muted';
  const seg = (on: boolean) => `flex-1 rounded-xl py-2 ${on ? 'bg-bg font-medium' : 'text-muted'}`;
  const activities: Activity[] = mode === 'health' ? ['low', 'moderate', 'high', 'intense'] : ['low', 'moderate', 'high'];

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 8vh)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
      {step === 1 ? (
        <>
          <div className="flex self-end rounded-full bg-card p-0.5 text-sm">
            {(['zh', 'en'] as Lang[]).map((l) => (
              <button key={l} type="button" onClick={() => updateSettings({ lang: l })} className={`rounded-full px-3 py-1 ${s.lang === l ? 'bg-bg font-medium' : 'text-muted'}`}>
                {l === 'zh' ? '中文' : 'EN'}
              </button>
            ))}
          </div>
          <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" className="mt-8 h-16 w-16 rounded-2xl" />
          <h1 className="mt-6 text-3xl font-semibold">{t('onboard.title')}</h1>
          <p className="mt-2 text-muted">{t('onboard.intro')}</p>
          <label className="mt-10 block">
            <span className="text-sm text-muted">{t('settings.passcode')}</span>
            <input type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} value={passcode} onChange={(e) => setPasscode(e.target.value)} placeholder={t('settings.passcodeHint')} className={field} />
          </label>
          <div className="flex-1" />
          {isIosBrowserTab() && <p className="mb-4 text-xs leading-relaxed text-muted">{t('onboard.install')}</p>}
          <button type="button" onClick={() => setStep(2)} disabled={!passcode.trim()} className="rounded-full bg-accent py-3.5 font-medium text-on-accent disabled:opacity-40">
            {t('onboard.next')}
          </button>
        </>
      ) : (
        <>
          <h1 className="text-3xl font-semibold">{t('onboard.modeTitle')}</h1>
          <div role="radiogroup" aria-label={t('onboard.modeTitle')} className="mt-4 grid grid-cols-2 gap-3">
            {(['pregnancy', 'health'] as Mode[]).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => pickMode(m)} className={`rounded-2xl border px-4 py-3 text-left ${mode === m ? 'border-accent bg-accent-soft' : 'border-transparent bg-card'}`}>
                <span className={`block font-medium ${mode === m ? 'text-accent' : ''}`}>{t(m === 'health' ? 'onboard.modeHealth' : 'onboard.modePregnancy')}</span>
                <span className="mt-1 block text-xs leading-relaxed text-muted">{t(m === 'health' ? 'onboard.modeHealthHint' : 'onboard.modePregnancyHint')}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">{t('onboard.modeNote')}</p>

          {mode && (
            <>
              <h2 className="mt-7 text-lg font-medium">{t('onboard.profileTitle')}</h2>
              <p className="mt-1 text-sm text-muted">{t(mode === 'health' ? 'onboard.profileHintHealth' : 'onboard.profileHint')}</p>
              {mode === 'pregnancy' ? (
                <label className="mt-4 block">
                  <span className="text-sm text-muted">{t('settings.dueDate')}</span>
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={field} />
                </label>
              ) : (
                <div className="mt-4">
                  <span className="text-sm text-muted">{t('settings.sex')}</span>
                  <div role="radiogroup" aria-label={t('settings.sex')} className="mt-1 flex rounded-2xl bg-card p-1 text-sm">
                    {(['female', 'male'] as Sex[]).map((x) => (
                      <button key={x} type="button" role="radio" aria-checked={sex === x} onClick={() => setSex(x)} className={seg(sex === x)}>
                        {t(`sex.${x}`)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-sm text-muted">{t('settings.age')}</span>
                  <input type="number" inputMode="numeric" min={0} value={age} onChange={(e) => setAge(e.target.value)} placeholder="30" className={field} />
                </label>
                <label className="block">
                  <span className="text-sm text-muted">{t('settings.height')} (cm)</span>
                  <input type="number" inputMode="numeric" min={0} value={height} onChange={(e) => setHeight(e.target.value)} placeholder={mode === 'health' ? '170' : '160'} className={field} />
                </label>
                {mode === 'pregnancy' && (
                  <label className="block">
                    <span className="text-sm text-muted">{t('settings.preKg')} (kg)</span>
                    <input type="number" inputMode="decimal" step={0.1} min={0} value={preKg} onChange={(e) => setPreKg(e.target.value)} placeholder="55" className={field} />
                  </label>
                )}
                <label className={`block ${mode === 'health' ? 'col-span-2' : ''}`}>
                  <span className="text-sm text-muted">{t(mode === 'health' ? 'onboard.weight' : 'onboard.currentKg')} (kg)</span>
                  <input type="number" inputMode="decimal" step={0.1} min={0} value={nowKg} onChange={(e) => setNowKg(e.target.value)} placeholder={mode === 'health' ? '65' : '58'} className={field} />
                </label>
              </div>
              <div className="mt-3">
                <span className="text-sm text-muted">{t('settings.activity')}</span>
                <div role="radiogroup" aria-label={t('settings.activity')} className="mt-1 flex rounded-2xl bg-card p-1 text-sm">
                  {activities.map((a) => (
                    <button key={a} type="button" role="radio" aria-checked={activity === a} onClick={() => setActivity(a)} className={seg(activity === a)}>
                      {t(`activity.${a}`)}
                    </button>
                  ))}
                </div>
                {mode === 'health' && <p className="mt-1.5 text-xs leading-relaxed text-muted">{t('settings.activityHint')}</p>}
              </div>
              {mode === 'health' && (
                <div className="mt-3">
                  <span className="text-sm text-muted">{t('settings.goal')}</span>
                  <div role="radiogroup" aria-label={t('settings.goal')} className="mt-1 flex rounded-2xl bg-card p-1 text-sm">
                    {GOALS.map((g) => (
                      <button key={g} type="button" role="radio" aria-checked={goal === g} onClick={() => setGoal(g)} className={seg(goal === g)}>
                        {t(`goal.${g}`)}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">{t(`goalHint.${goal}`)}</p>
                </div>
              )}
            </>
          )}
          <div className="min-h-6 flex-1" />
          <button type="button" onClick={() => void finish(true)} disabled={!profileValid} className="rounded-full bg-accent py-3.5 font-medium text-on-accent disabled:opacity-40">
            {t('onboard.start')}
          </button>
          <button type="button" onClick={() => void finish(false)} disabled={!mode} className="mt-3 py-2 text-sm text-muted disabled:opacity-40">
            {t('onboard.skip')}
          </button>
        </>
      )}
    </div>
  );
}
