import { useApp } from '../app/appContext';
import { strings } from '../content/strings';

export function Notices() {
  const { notices, dismissNotice } = useApp();
  if (!notices.length) return null;
  return (
    <div className="relative z-20 mx-auto flex w-full max-w-2xl flex-col gap-2 px-3 pt-2" role="status" aria-live="polite">
      {notices.map((n) => (
        <div key={n.id} className={`glass flex items-start gap-3 p-3 ${n.kind === 'error' ? 'border-[color:var(--rose)]' : ''}`}>
          <p className="flex-1 text-base">{strings.storage[n.text as keyof typeof strings.storage] as string}</p>
          <button type="button" className="touch-target rounded-xl bg-surface-2 px-3 font-bold" onClick={() => dismissNotice(n.id)}>
            {strings.storage.dismiss}
          </button>
        </div>
      ))}
    </div>
  );
}
