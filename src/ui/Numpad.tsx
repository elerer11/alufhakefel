import { Delete } from 'lucide-react';
import { strings, txt } from '../content/strings';

/** לוח מקשים 3×4 בסדר LTR: 7 8 9 / 4 5 6 / 1 2 3 / ⌫ 0 אישור */
export function Numpad({ onDigit, onBackspace, onSubmit, disabled, submitDisabled, niqqud }: { onDigit(d: number): void; onBackspace(): void; onSubmit(): void; disabled?: boolean; submitDisabled?: boolean; niqqud: boolean }) {
  const key = 'touch-target flex items-center justify-center rounded-2xl border border-line bg-surface-2 text-3xl font-bold math-ltr active:scale-95 disabled:opacity-40';
  return (
    <div className="math-ltr mx-auto grid w-full max-w-xs grid-cols-3 gap-2" role="group" aria-label={strings.app.numpad}>
      {[7, 8, 9, 4, 5, 6, 1, 2, 3].map((d) => (
        <button key={d} type="button" className={`${key} h-16`} disabled={disabled} onPointerDown={(e) => e.preventDefault()} onClick={() => onDigit(d)} data-numpad>
          {d}
        </button>
      ))}
      <button type="button" className={`${key} h-16`} disabled={disabled} aria-label={strings.session.backspace} onPointerDown={(e) => e.preventDefault()} onClick={onBackspace} data-numpad>
        <Delete aria-hidden="true" />
      </button>
      <button type="button" className={`${key} h-16`} disabled={disabled} onPointerDown={(e) => e.preventDefault()} onClick={() => onDigit(0)} data-numpad>
        0
      </button>
      <button
        type="button"
        className="touch-target h-16 rounded-2xl bg-accent text-xl font-extrabold text-accent-ink disabled:opacity-40"
        style={{ direction: 'rtl' }}
        disabled={disabled || submitDisabled}
        onPointerDown={(e) => e.preventDefault()}
        onClick={onSubmit}
        data-numpad
      >
        {txt(strings.session.submit, niqqud)}
      </button>
    </div>
  );
}
