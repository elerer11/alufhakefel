import { strings } from '../content/strings';
import { ltr } from '../content/he';
import type { Diagnosis } from '../domain/diagnosis';
import { getTailoredStrategies } from '../domain/strategies';
import type { MasteryState, PairKey, SessionQuestion } from '../domain/types';
import { productOf } from './questionText';
import { ArrayGrid, EqualGroups, NumberLine } from '../ui/MathVisuals';
import { Button } from '../ui/Button';

/** תיבת התשובה – לא <input>, כדי שלא תיפתח מקלדת מערכת במגע */
export function AnswerBox({ entry, wrongMarked, boxRef, solved }: { entry: string; wrongMarked: boolean; boxRef?: React.Ref<HTMLSpanElement>; solved?: boolean }) {
  const s = strings.session;
  return (
    <span
      ref={boxRef}
      role="textbox"
      tabIndex={0}
      aria-label={`${s.answerLabel}: ${entry || s.answerEmpty}${wrongMarked ? `. ${s.markedToReplace}` : ''}`}
      data-testid="answer-box"
      className={`num inline-flex min-w-[2.6ch] items-center justify-center rounded-2xl border-4 px-2 ${
        solved ? 'border-[color:var(--emerald)]' : wrongMarked ? 'border-dashed border-[color:var(--amber)]' : 'border-[color:var(--accent)]'
      } bg-surface-2`}
    >
      {entry || <span className="text-ink-muted" aria-hidden="true">?</span>}
    </span>
  );
}

export function Expression({ q, box }: { q: SessionQuestion; box: React.ReactNode }) {
  const p = productOf(q);
  const cls = 'num';
  return (
    <p className="math-ltr flex flex-wrap items-center justify-center gap-x-3 text-5xl font-extrabold sm:text-6xl" data-testid="expression" data-a={q.displayA} data-b={q.displayB} data-kind={q.kind}>
      {q.kind === 'divide' ? (
        <>
          <span className={cls}>{p}</span>
          <span aria-hidden="true">÷</span>
          <span className="sr-only">{strings.app.dividedBy}</span>
          <span className={cls}>{q.displayA}</span>
        </>
      ) : q.kind === 'missing_a' ? (
        <>
          {box}
          <span aria-hidden="true">×</span>
          <span className={cls}>{q.displayB}</span>
        </>
      ) : (
        <>
          <span className={cls}>{q.displayA}</span>
          <span aria-hidden="true">×</span>
          <span className="sr-only">{strings.app.times}</span>
          {q.kind === 'missing_b' ? box : <span className={cls}>{q.displayB}</span>}
        </>
      )}
      <span aria-hidden="true">=</span>
      {q.kind === 'multiply' || q.kind === 'divide' ? box : <span className={cls}>{p}</span>}
    </p>
  );
}

/** ציור מלא של התרגיל לפי המוסכמה a × b = a שורות של b */
export function FullDrawing({ q }: { q: SessionQuestion }) {
  if (q.kind === 'divide') return <NumberLine jumps={q.displayB} size={q.displayA} label={strings.help.jumpsOf(q.displayB, q.displayA)} />;
  return <ArrayGrid rows={q.displayA} cols={q.displayB} label={strings.help.rowsOf(q.displayA, q.displayB)} />;
}

/** פתרון בשלבים: אסטרטגיה מותאמת אם העוגנים מוכרים, אחרת חיבור חוזר */
export function SolvedSteps({ q, stateOf }: { q: SessionQuestion; stateOf: (k: PairKey) => MasteryState }) {
  const h = strings.help;
  if (q.kind === 'divide') {
    return <p className="text-xl">{h.divideSteps(productOf(q), q.displayA, q.displayB)}</p>;
  }
  const t = getTailoredStrategies(q.displayA, q.displayB, stateOf);
  const steps = t.primary?.steps.map((st) => st.expr) ?? null;
  return (
    <div className="flex flex-col gap-2">
      <p className="font-bold">{h.steps}</p>
      {steps ? (
        <ol className="math-ltr flex flex-col gap-1 text-xl">
          {steps.map((e) => (
            <li key={e} className="num">
              {e}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-xl">{h.repeated(q.displayA, q.displayB)}</p>
      )}
      <p className="num math-ltr text-2xl font-extrabold">{`${q.displayA} × ${q.displayB} = ${productOf(q)}`}</p>
    </div>
  );
}

/** מדרג העזרה: 1 שאלה מכוונת, 2 ציור חלקי, 3 פתרון בשלבים */
export function LadderHelp({ q, level, stateOf }: { q: SessionQuestion; level: 1 | 2 | 3; stateOf: (k: PairKey) => MasteryState }) {
  const h = strings.help;
  const p = productOf(q);
  if (level === 1) {
    return <p className="text-xl">{q.kind === 'divide' ? strings.session.divisionHint(p, q.displayA) : h.guided(q.displayA, q.displayB)}</p>;
  }
  if (level === 2) {
    if (q.kind === 'divide') {
      const shown = Math.max(1, Math.floor(q.displayB / 2));
      return (
        <div className="flex flex-col gap-2">
          <p className="text-xl">{h.partialDrawing}</p>
          <NumberLine jumps={q.displayB} size={q.displayA} shownJumps={shown} label={strings.help.jumpsOf(shown, q.displayA)} />
        </div>
      );
    }
    const filled = Math.max(1, Math.ceil(q.displayA / 2));
    return (
      <div className="flex flex-col gap-2">
        <p className="text-xl">{h.partialDrawing}</p>
        <ArrayGrid rows={filled} cols={q.displayB} emptyRows={q.displayA - filled} label={q.displayA - filled ? `${h.rowsOf(filled, q.displayB)}, ${h.emptyRows(q.displayA - filled)}` : h.rowsOf(filled, q.displayB)} />
      </div>
    );
  }
  return <SolvedSteps q={q} stateOf={stateOf} />;
}

/** הסבר לפי האבחון – רק הסבר שמתאים בדיוק לתשובה שניתנה (סעיף 6.2) */
export function DiagnosisView({ q, diag, addedRow, onAddRow }: { q: SessionQuestion; diag: Diagnosis | null; addedRow: boolean; onAddRow(): void }) {
  const d = strings.diagnosis;
  const h = strings.help;
  const a = q.displayA;
  const b = q.displayB;
  if (q.kind === 'divide' || !diag) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-xl">{d.divide(productOf(q), q.displayA)}</p>
        <FullDrawing q={q} />
      </div>
    );
  }
  switch (diag.kind) {
    case 'missing_group': {
      const rows = diag.rowsShown ?? a - 1;
      const step = diag.completionStep;
      return (
        <div className="flex flex-col gap-2">
          <p className="text-xl">{d.missing_group(diag.answer, rows, b)}</p>
          {addedRow ? (
            <>
              <ArrayGrid rows={a} cols={b} highlightRows={a - rows} highlightLast label={h.rowsOf(a, b)} />
              {step && (
                <p className="text-xl">
                  {h.completeSum} <span className="num font-extrabold">{ltr(`${step.from} + ${step.add} = □`)}</span>
                </p>
              )}
            </>
          ) : (
            <>
              <ArrayGrid rows={rows} cols={b} emptyRows={a - rows} label={`${h.rowsOf(rows, b)}, ${h.emptyRows(a - rows)}`} />
              <Button variant="primary" onClick={onAddRow}>
                {h.addRow(b)}
              </Button>
            </>
          )}
        </div>
      );
    }
    case 'extra_group':
      return (
        <div className="flex flex-col gap-2">
          <p className="text-xl">{d.extra_group(diag.answer, diag.rowsShown ?? a + 1, b, a)}</p>
          <ArrayGrid rows={a} cols={b} label={h.rowsOf(a, b)} />
        </div>
      );
    case 'missing_in_group':
    case 'extra_in_group':
      return (
        <div className="flex flex-col gap-2">
          <p className="text-xl">{diag.kind === 'missing_in_group' ? d.missing_in_group(diag.answer, a, b) : d.extra_in_group(diag.answer, a, b)}</p>
          <ArrayGrid rows={a} cols={b} label={h.rowsOf(a, b)} />
        </div>
      );
    case 'addition':
      return (
        <div className="flex flex-col gap-2">
          <p className="text-xl">{d.addition(a, b, diag.answer)}</p>
          <EqualGroups groups={a} perGroup={b} label={h.groupsOf(a, b)} />
        </div>
      );
    case 'digit_reversal':
      return (
        <div className="flex flex-col gap-2">
          <p className="text-xl">{d.digit_reversal}</p>
          <ArrayGrid rows={a} cols={b} label={h.rowsOf(a, b)} />
        </div>
      );
    case 'table_confusion': {
      const c = diag.confusedWith!;
      return (
        <div className="flex flex-col gap-2">
          <p className="text-xl">{d.table_confusion(diag.answer, c.rows, c.cols, a, b)}</p>
          <div className="grid grid-cols-2 items-start gap-3" aria-label={h.compareArrays} role="group">
            <figure>
              <ArrayGrid rows={c.rows} cols={c.cols} size={12} label={h.rowsOf(c.rows, c.cols)} color="var(--violet)" />
              <figcaption className="mt-1 text-center text-base">{h.rowsOf(c.rows, c.cols)}</figcaption>
            </figure>
            <figure>
              <ArrayGrid rows={a} cols={b} size={12} label={h.rowsOf(a, b)} />
              <figcaption className="mt-1 text-center text-base">{h.rowsOf(a, b)}</figcaption>
            </figure>
          </div>
        </div>
      );
    }
    case 'ambiguous':
      return (
        <div className="flex flex-col gap-2">
          <p className="text-xl">{h.checkDrawing}</p>
          <ArrayGrid rows={a} cols={b} label={h.rowsOf(a, b)} />
        </div>
      );
    default:
      return (
        <div className="flex flex-col gap-2">
          <p className="text-xl">{h.generalDrawing(a, b)}</p>
          <ArrayGrid rows={a} cols={b} label={h.rowsOf(a, b)} />
        </div>
      );
  }
}
