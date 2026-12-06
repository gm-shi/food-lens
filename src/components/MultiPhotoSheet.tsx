import { MAX_PHOTOS } from '../lib/api';
import { useT } from '../i18n';

/**
 * Asked after several photos were picked together: are they one meal (analysed together) or separate
 * meals (one entry per photo)? `capped` says more than the limit were picked and only the first ones kept.
 */
export default function MultiPhotoSheet({ count, capped, onOne, onSeparate, onClose }: { count: number; capped: boolean; onOne: () => void; onSeparate: () => void; onClose: () => void }) {
  const t = useT();
  const choice = 'w-full rounded-2xl bg-bg px-4 py-3 text-left active:scale-[0.99]';
  return (
    <div className="fixed inset-0 z-30 flex items-end bg-ink/30" onClick={onClose}>
      <div role="dialog" aria-label={t('multi.ask', { n: count })} className="mx-auto w-full max-w-md rounded-t-3xl bg-card px-5 pt-5" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }} onClick={(e) => e.stopPropagation()}>
        <p className="font-medium">{t('multi.ask', { n: count })}</p>
        {capped && <p className="mt-1 text-xs text-muted">{t('multi.capped', { max: MAX_PHOTOS })}</p>}
        <div className="mt-4 space-y-2">
          <button type="button" onClick={onOne} className={choice}>
            <span className="block font-medium text-accent">{t('multi.one')}</span>
            <span className="mt-0.5 block text-xs text-muted">{t('multi.oneHint')}</span>
          </button>
          <button type="button" onClick={onSeparate} className={choice}>
            <span className="block font-medium text-accent">{t('multi.separate', { n: count })}</span>
            <span className="mt-0.5 block text-xs text-muted">{t('multi.separateHint')}</span>
          </button>
        </div>
        <button type="button" onClick={onClose} className="mt-3 w-full rounded-full border border-line py-3 font-medium">
          {t('analyze.cancel')}
        </button>
      </div>
    </div>
  );
}
