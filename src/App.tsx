import { useEffect, useState } from 'react';
import { localDateKey } from './lib/db';
import { useSettings } from './lib/settings';
import Onboarding from './screens/Onboarding';
import Today from './screens/Today';
import Weight from './screens/Weight';
import History from './screens/History';
import Settings from './screens/Settings';
import Analyze, { type MealInput, type SavedMeal } from './screens/Analyze';
import Batch from './screens/Batch';
import MultiPhotoSheet from './components/MultiPhotoSheet';
import TabBar, { type Tab } from './components/TabBar';
import { MAX_PHOTOS } from './lib/api';

/** Photos picked together, and the day they are for when one was chosen (History's "add to this day"). */
interface PhotoSet {
  files: File[];
  date?: string;
}

export default function App() {
  const settings = useSettings();
  const [tab, setTab] = useState<Tab>('today');
  const [input, setInput] = useState<MealInput | null>(null);
  /** A day History should open on: set when a meal was saved to an earlier day, so it can be seen at once. */
  const [historyFocus, setHistoryFocus] = useState<string | null>(null);
  /** Several photos just picked, waiting for the answer "one meal or separate meals?" */
  const [pending, setPending] = useState<(PhotoSet & { capped: boolean }) | null>(null);
  /** Several photos being logged as separate meals */
  const [batch, setBatch] = useState<PhotoSet | null>(null);

  useEffect(() => {
    document.documentElement.lang = settings.lang === 'zh' ? 'zh-CN' : 'en';
  }, [settings.lang]);

  function changeTab(next: Tab) {
    setHistoryFocus(null);
    setTab(next);
  }

  function closeAnalyze(saved?: SavedMeal) {
    setInput(null);
    if (!saved) return;
    const earlier = saved.date !== localDateKey();
    setHistoryFocus(earlier ? saved.date : null);
    if (earlier) setTab('history');
  }

  /** One photo goes straight to the result screen; several first ask what they are. */
  function pick(files: File[], date?: string) {
    if (date) setHistoryFocus(date);
    if (files.length === 1) setInput({ kind: 'photo', file: files[0], date });
    else if (files.length > 1) setPending({ files: files.slice(0, MAX_PHOTOS), capped: files.length > MAX_PHOTOS, date });
  }

  function closeBatch(saved?: { dates: string[] }) {
    setBatch(null);
    if (!saved) return;
    const earlier = saved.dates.filter((d) => d !== localDateKey());
    // Meals that went to earlier days are shown in History: on that day when it is one day, on the full list otherwise.
    setHistoryFocus(earlier.length === 1 && saved.dates.length === 1 ? earlier[0] : null);
    if (earlier.length) setTab('history');
  }

  if (!settings.onboarded) return <Onboarding />;
  if (input) return <Analyze input={input} onClose={closeAnalyze} />;
  if (batch) return <Batch files={batch.files} date={batch.date} onClose={closeBatch} />;

  return (
    <div className="mx-auto min-h-dvh max-w-md">
      {tab === 'today' && <Today onPick={(files) => pick(files)} onText={(text) => setInput({ kind: 'text', text })} onEdit={(meal) => setInput({ kind: 'edit', meal })} onOpenSettings={() => setTab('settings')} />}
      {tab === 'weight' && <Weight />}
      {tab === 'history' && (
        <History
          key={historyFocus ?? ''}
          focusDate={historyFocus}
          onEdit={(meal) => setInput({ kind: 'edit', meal })}
          onPick={(files, date) => pick(files, date)}
          onText={(text, date) => {
            setHistoryFocus(date);
            setInput({ kind: 'text', text, date });
          }}
        />
      )}
      {tab === 'settings' && <Settings />}
      <TabBar tab={tab} onChange={changeTab} />
      {pending && (
        <MultiPhotoSheet
          count={pending.files.length}
          capped={pending.capped}
          onClose={() => setPending(null)}
          onOne={() => {
            setInput({ kind: 'photos', files: pending.files, date: pending.date });
            setPending(null);
          }}
          onSeparate={() => {
            setBatch({ files: pending.files, date: pending.date });
            setPending(null);
          }}
        />
      )}
    </div>
  );
}
