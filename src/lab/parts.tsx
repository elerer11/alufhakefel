import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { RotateCw } from 'lucide-react';
import { strings, txt } from '../content/fullStrings';
import { ltr } from '../content/he';
import { audio } from '../services/audioService';
import { ArrayGrid, Baskets, Bundles, EqualGroups, FamilyTriangle, NoPlates, NumberLine, Pairs, SplitArray } from '../ui/MathVisuals';
import { Button } from '../ui/Button';

/**
 * אבני הבניין של המעבדה: ציורים לפי תיאור נתונים, שאלת מספר, שאלת בחירה ורכיבי עבודה.
 * כל רכיב עובד במקלדת (כפתורים ושדות רגילים), ומודיע בסיום אם נעזרו ברמז.
 */
export type Help = 'independent' | 'hint';

export type Visual =
  | { k: 'groups'; groups: number; per: number }
  | { k: 'baskets'; counts: number[] }
  | { k: 'line'; jumps: number; size: number; shown?: number }
  | {
      k: 'array';
      rows: number;
      cols: number;
      emptyRows?: number;
      highlightRows?: number;
      highlightLast?: boolean;
    }
  | { k: 'compare'; left: [number, number]; right: [number, number] }
  | { k: 'family'; a: number; b: number }
  | { k: 'bundles'; tens: number }
  | { k: 'pairs'; n: number }
  | { k: 'plates'; groups: number; per: number }
  | { k: 'split'; rows: number; cols: number; at: number }
  | { k: 'multi'; a: number; b: number };

export function VisualView({ v }: { v: Visual }) {
  const W = strings.w;
  switch (v.k) {
    case 'groups':
      return <EqualGroups groups={v.groups} perGroup={v.per} label={W.groupsLabel(v.groups, v.per)} />;
    case 'baskets':
      return <Baskets counts={v.counts} label={W.basketsLabel(v.counts)} />;
    case 'line':
      return <NumberLine jumps={v.jumps} size={v.size} shownJumps={v.shown} label={W.lineLabel(v.shown ?? v.jumps, v.size)} />;
    case 'array':
      return <ArrayGrid rows={v.rows} cols={v.cols} emptyRows={v.emptyRows} highlightRows={v.highlightRows} highlightLast={v.highlightLast} label={W.arrayLabel(v.rows, v.cols)} />;
    case 'compare':
      return (
        <div className="grid grid-cols-2 items-start gap-3" role="group" aria-label={W.compare}>
          {[v.left, v.right].map(([r, c], i) => (
            <figure key={i}>
              <ArrayGrid rows={r} cols={c} size={12} label={W.arrayLabel(r, c)} color={i ? 'var(--violet)' : undefined} />
              <figcaption className="mt-1 text-center text-base">{W.rowsOf(r, c)}</figcaption>
            </figure>
          ))}
        </div>
      );
    case 'family':
      return (
        <div className="flex flex-wrap items-center justify-center gap-4">
          <FamilyTriangle a={v.a} b={v.b} label={W.family(v.a * v.b, v.a, v.b)} />
          <ul className="num math-ltr flex flex-col gap-1 text-xl font-bold" aria-label={W.familyFacts}>
            <li>{`${v.a} × ${v.b} = ${v.a * v.b}`}</li>
            <li>{`${v.b} × ${v.a} = ${v.a * v.b}`}</li>
            <li>{`${v.a * v.b} ÷ ${v.a} = ${v.b}`}</li>
            <li>{`${v.a * v.b} ÷ ${v.b} = ${v.a}`}</li>
          </ul>
        </div>
      );
    case 'bundles':
      return <Bundles tens={v.tens} label={W.bundles(v.tens)} />;
    case 'pairs':
      return <Pairs n={v.n} label={W.pairs(v.n)} />;
    case 'plates':
      return v.groups === 0 ? <NoPlates label={W.platesLabel(0, v.per)} /> : <EqualGroups groups={v.groups} perGroup={v.per} label={W.platesLabel(v.groups, v.per)} />;
    case 'split':
      return <SplitArray rows={v.rows} cols={v.cols} split={v.at} label={W.cutAt(v.at, v.rows - v.at, v.cols)} />;
    case 'multi':
      return <RepresentationSwitcher a={v.a} b={v.b} />;
  }
}

/** החלפת ייצוג בלחיצה: צלחות, חיבור חוזר, קפיצות ומערך (עם סיבוב) – לאותו a × b */
export function RepresentationSwitcher({ a, b }: { a: number; b: number }) {
  const [rep, setRep] = useState<'groups' | 'add' | 'line' | 'array'>('groups');
  const [rot, setRot] = useState(false);
  const labels = strings.w.reps;
  const [r, c] = rot ? [b, a] : [a, b];
  return (
    <div className="flex flex-col items-center gap-3">
      <div role="group" aria-label={strings.w.repLabel} className="flex flex-wrap justify-center gap-2">
        {(Object.keys(labels) as Array<keyof typeof labels>).map((k) => (
          <Button key={k} variant={rep === k ? 'primary' : 'ghost'} aria-pressed={rep === k} onClick={() => setRep(k)}>
            {labels[k]}
          </Button>
        ))}
      </div>
      <div aria-live="polite" className="w-full">
        {rep === 'groups' && <EqualGroups groups={a} perGroup={b} label={strings.w.groupsLabel(a, b)} />}
        {rep === 'add' && <p className="num math-ltr text-center text-3xl font-extrabold">{`${Array.from({ length: a }, () => b).join(' + ')} = ${a * b}`}</p>}
        {rep === 'line' && <NumberLine jumps={a} size={b} label={strings.w.lineLabel(a, b)} />}
        {rep === 'array' && (
          <div className="flex flex-col items-center gap-2">
            <ArrayGrid rows={r} cols={c} label={strings.w.arrayLabel(r, c)} />
            <Button onClick={() => setRot((x) => !x)} className="flex items-center gap-2">
              <RotateCw aria-hidden="true" /> {strings.w.rotate}
            </Button>
            {rot && <p className="text-center text-lg">{strings.w.rotated(r, c)}</p>}
          </div>
        )}
      </div>
      <p className="text-center text-lg">
        {ltr(`${a} × ${b} = ${a * b}`)} · {ltr(`${b} × ${a} = ${a * b}`)}
      </p>
    </div>
  );
}

function Feedback({ ok, text }: { ok: boolean | null; text: string | null }) {
  return (
    <p className={`min-h-[1.75rem] text-lg font-bold ${ok ? 'text-[color:var(--emerald)]' : ''}`} role="status" aria-live="polite">
      {text}
    </p>
  );
}

function HintBox({ hint, shown, onShow, niqqud }: { hint: string; shown: boolean; onShow(): void; niqqud: boolean }) {
  return shown ? (
    <p className="rounded-2xl border border-dashed border-[color:var(--amber)] p-3 text-lg" role="note">
      {hint}
    </p>
  ) : (
    <Button variant="ghost" onClick={onShow} className="self-start">
      {txt(strings.lesson.hint, niqqud)}
    </Button>
  );
}

/** שאלת מספר: שדה רגיל (מקלדת או מגע), ״בדיקה״, רמז, והסבר ממוקד לטעות מוכרת */
export function NumberAnswer({
  prompt,
  answer,
  hint,
  explainWrong,
  visual,
  after,
  predict,
  onDone,
  niqqud,
  testId,
  hideHint,
}: {
  prompt: string;
  answer: number;
  hint: string;
  explainWrong?: (v: number) => string | null;
  visual?: Visual;
  after?: Visual;
  predict?: boolean;
  onDone(h: Help): void;
  niqqud: boolean;
  testId?: string;
  hideHint?: boolean;
}) {
  const L = strings.lesson;
  const id = useId();
  const [val, setVal] = useState('');
  const [hintShown, setHintShown] = useState(false);
  const [fb, setFb] = useState<{ ok: boolean | null; text: string | null }>({
    ok: null,
    text: null,
  });
  const [solved, setSolved] = useState(false);
  const check = () => {
    if (solved || val === '') return;
    const v = Number(val);
    if (v === answer) {
      setSolved(true);
      setFb({ ok: true, text: L.correct });
      audio.play('correct');
      onDone(hintShown ? 'hint' : 'independent');
    } else setFb({ ok: false, text: explainWrong?.(v) ?? L.notYet });
  };
  return (
    <div className="flex flex-col gap-3" data-testid={testId ?? 'number-part'} data-expected={answer}>
      <label htmlFor={id} className="text-xl font-bold">
        {prompt}
      </label>
      {predict && !solved && <p className="text-base text-ink-muted">{L.predictNote}</p>}
      {visual && <VisualView v={visual} />}
      {solved && after && <VisualView v={after} />}
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          className="num math-ltr touch-target w-32 rounded-2xl border-4 border-[color:var(--accent)] bg-surface-2 px-3 text-center text-3xl font-extrabold"
          value={val}
          readOnly={solved}
          onChange={(e) => setVal(e.target.value.replace(/\D/g, '').slice(0, 4))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              check();
            }
          }}
          data-testid="answer-input"
        />
        <Button variant="primary" onClick={check} disabled={solved || val === ''} data-testid="check">
          {txt(L.check, niqqud)}
        </Button>
      </div>
      <Feedback {...fb} />
      {!solved && !hideHint && <HintBox hint={hint} shown={hintShown} onShow={() => setHintShown(true)} niqqud={niqqud} />}
    </div>
  );
}

/** שאלת בחירה. correct: מזהה התשובה הנכונה, או 'any' לבחירה אישית (נרשמת) */
export function ChoiceAnswer({
  prompt,
  options,
  correct,
  explain,
  hint,
  visual,
  onDone,
  niqqud,
  hideHint,
}: {
  prompt: string;
  options: Array<{ id: string; label: string }>;
  correct: string | 'any';
  explain: string;
  hint: string;
  visual?: Visual;
  onDone(h: Help, choice: string): void;
  niqqud: boolean;
  hideHint?: boolean;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [hintShown, setHintShown] = useState(false);
  const [wrong, setWrong] = useState<string[]>([]);
  const solved = picked !== null;
  const choose = (id: string) => {
    if (solved) return;
    if (correct === 'any' || id === correct) {
      setPicked(id);
      audio.play('correct');
      onDone(hintShown || wrong.length > 0 ? 'hint' : 'independent', id);
    } else setWrong((w) => [...w, id]);
  };
  return (
    <div className="flex flex-col gap-3" data-testid="choice-part" data-correct={correct}>
      <p className="text-xl font-bold">{prompt}</p>
      {visual && <VisualView v={visual} />}
      <div role="group" aria-label={prompt} className="flex flex-col gap-2">
        {options.map((o) => (
          <Button key={o.id} variant={picked === o.id ? 'primary' : 'secondary'} aria-pressed={picked === o.id} disabled={solved && picked !== o.id} onClick={() => choose(o.id)} className="text-start" data-choice={o.id}>
            {o.label}
            {wrong.includes(o.id) && <span className="sr-only"> – {strings.lesson.notYet}</span>}
          </Button>
        ))}
      </div>
      <Feedback ok={solved ? true : wrong.length ? false : null} text={solved ? explain : wrong.length ? strings.lesson.notYet : null} />
      {!solved && !hideHint && <HintBox hint={hint} shown={hintShown} onShow={() => setHintShown(true)} niqqud={niqqud} />}
    </div>
  );
}

/** חלוקת פירות לסלסילות: מסתיים כשכל הסלסילות שוות וכל הפירות חולקו */
export function DistributeWidget({ prompt, total, baskets, hint, onDone, niqqud }: { prompt: string; total: number; baskets: number; hint: string; onDone(h: Help): void; niqqud: boolean }) {
  const W = strings.w;
  const [counts, setCounts] = useState(() => Array.from({ length: baskets }, () => 0));
  const [hintShown, setHintShown] = useState(false);
  const left = total - counts.reduce((s, n) => s + n, 0);
  const done = left === 0 && counts.every((n) => n === counts[0]);
  const reported = useRef(false);
  useEffect(() => {
    if (done && !reported.current) {
      reported.current = true;
      audio.play('correct');
      onDone(hintShown ? 'hint' : 'independent');
    }
  }, [done, hintShown, onDone]);
  const change = (i: number, d: number) => setCounts((c) => c.map((n, k) => (k === i ? Math.max(0, n + d) : n)));
  return (
    <div className="flex flex-col gap-3" data-testid="distribute-part" data-total={total} data-baskets={baskets}>
      <p className="text-xl font-bold">{prompt}</p>
      <Baskets counts={counts} label={W.basketsLabel(counts)} />
      <p className="num text-lg font-bold" aria-live="polite">
        {W.left(left)}
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        {counts.map((n, i) => (
          <div key={i} className="flex flex-col items-center gap-1 rounded-2xl border border-line p-2">
            <span className="text-base">{W.basket(i + 1, n)}</span>
            <div className="flex gap-2">
              <Button onClick={() => change(i, 1)} disabled={done || left <= 0} aria-label={W.addTo(i + 1)} data-testid={`basket-add-${i}`}>
                +
              </Button>
              <Button onClick={() => change(i, -1)} disabled={done || n === 0} aria-label={W.removeFrom(i + 1)}>
                −
              </Button>
            </div>
          </div>
        ))}
      </div>
      <Feedback ok={done ? true : null} text={done ? W.equalDone(counts[0]!) : left === 0 ? W.notEqual : null} />
      {!done && <HintBox hint={hint} shown={hintShown} onShow={() => setHintShown(true)} niqqud={niqqud} />}
    </div>
  );
}

/** קפיצות על ישר מספרים: מוסיפים ומסירים קפיצות עד היעד */
export function JumpsWidget({ prompt, size, target, hint, onDone, niqqud }: { prompt: string; size: number; target: number; hint: string; onDone(h: Help): void; niqqud: boolean }) {
  const W = strings.w;
  const [n, setN] = useState(0);
  const [hintShown, setHintShown] = useState(false);
  const done = n === target;
  const reported = useRef(false);
  useEffect(() => {
    if (done && !reported.current) {
      reported.current = true;
      audio.play('correct');
      onDone(hintShown ? 'hint' : 'independent');
    }
  }, [done, hintShown, onDone]);
  const max = target + 2;
  return (
    <div className="flex flex-col gap-3" data-testid="jumps-part" data-target={target}>
      <p className="text-xl font-bold">{prompt}</p>
      <NumberLine jumps={max} size={size} shownJumps={n} label={W.lineLabel(n, size)} />
      <p className="text-lg font-bold" aria-live="polite">
        {W.jumpsNow(n, size)}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => setN((v) => Math.min(max, v + 1))} disabled={done || n >= max} data-testid="jump-add">
          {W.jumpAdd}
        </Button>
        <Button onClick={() => setN((v) => Math.max(0, v - 1))} disabled={done || n === 0}>
          {W.jumpRemove}
        </Button>
      </div>
      {!done && <HintBox hint={hint} shown={hintShown} onShow={() => setHintShown(true)} niqqud={niqqud} />}
    </div>
  );
}

/** בניית מערך: מוסיפים ומורידים שורות ועמודות עד המידות המבוקשות */
export function BuildWidget({ prompt, rows, cols, startRows, startCols, hint, onDone, niqqud }: { prompt: string; rows: number; cols: number; startRows: number; startCols: number; hint: string; onDone(h: Help): void; niqqud: boolean }) {
  const W = strings.w;
  const [r, setR] = useState(startRows);
  const [c, setC] = useState(startCols);
  const [hintShown, setHintShown] = useState(false);
  const done = r === rows && c === cols;
  const reported = useRef(false);
  useEffect(() => {
    if (done && !reported.current) {
      reported.current = true;
      audio.play('correct');
      onDone(hintShown ? 'hint' : 'independent');
    }
  }, [done, hintShown, onDone]);
  return (
    <div className="flex flex-col gap-3" data-testid="build-part" data-rows={rows} data-cols={cols} data-cur-rows={r} data-cur-cols={c}>
      <p className="text-xl font-bold">{prompt}</p>
      <ArrayGrid rows={r} cols={c} size={18} label={W.arrayLabel(r, c)} />
      <p className="text-lg font-bold" aria-live="polite">
        {W.buildNow(r, c)}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => setR((v) => Math.min(10, v + 1))} disabled={done || r >= 10} data-testid="add-row">
          {W.addRow}
        </Button>
        <Button onClick={() => setR((v) => Math.max(1, v - 1))} disabled={done || r <= 1} data-testid="remove-row">
          {W.removeRow}
        </Button>
        <Button onClick={() => setC((v) => Math.min(10, v + 1))} disabled={done || c >= 10} data-testid="add-col">
          {W.addCol}
        </Button>
        <Button onClick={() => setC((v) => Math.max(1, v - 1))} disabled={done || c <= 1} data-testid="remove-col">
          {W.removeCol}
        </Button>
      </div>
      {!done && <HintBox hint={hint} shown={hintShown} onShow={() => setHintShown(true)} niqqud={niqqud} />}
    </div>
  );
}

/** סיבוב מערך: הכמות נשמרת, הקבוצות משתנות */
export function RotateWidget({ prompt, rows, cols, hint, onDone, niqqud }: { prompt: string; rows: number; cols: number; hint: string; onDone(h: Help): void; niqqud: boolean }) {
  const W = strings.w;
  const [rot, setRot] = useState(false);
  const [hintShown, setHintShown] = useState(false);
  const [r, c] = rot ? [cols, rows] : [rows, cols];
  return (
    <div className="flex flex-col gap-3" data-testid="rotate-part">
      <p className="text-xl font-bold">{prompt}</p>
      <ArrayGrid rows={r} cols={c} label={W.arrayLabel(r, c)} />
      <Button
        variant="primary"
        className="flex items-center justify-center gap-2 self-center"
        onClick={() => {
          if (!rot) {
            setRot(true);
            audio.play('correct');
            onDone(hintShown ? 'hint' : 'independent');
          }
        }}
        disabled={rot}
        data-testid="rotate"
      >
        <RotateCw aria-hidden="true" /> {W.rotate}
      </Button>
      <Feedback ok={rot ? true : null} text={rot ? W.rotated(r, c) : null} />
      {!rot && <HintBox hint={hint} shown={hintShown} onShow={() => setHintShown(true)} niqqud={niqqud} />}
    </div>
  );
}

/**
 * לוח פירוק (מפצל פילוג): קו חיתוך בצעדים שלמים 1..rows−1, מילוי שתי המכפלות החלקיות והסכום.
 * כל פיצול חיובי נכון מתקבל. אפשר לחזור ולנסות פירוק אחר.
 */
export function SplitWidget({
  prompt,
  rows,
  cols,
  hint,
  initialSplit,
  fixedSplit,
  lightsOff,
  onDone,
  niqqud,
  children,
  renderVisual,
  horizontal,
  hideHint,
  locked,
}: {
  prompt: string;
  rows: number;
  cols: number;
  hint: string;
  initialSplit?: number;
  fixedSplit?: number | null;
  lightsOff?: boolean;
  onDone(h: Help, split: number): void;
  niqqud: boolean;
  children?: ReactNode;
  renderVisual?: (split: number, solved: boolean) => ReactNode;
  horizontal?: boolean;
  hideHint?: boolean;
  locked?: boolean;
}) {
  const W = strings.w;
  const [split, setSplit] = useState(fixedSplit ?? initialSplit ?? Math.ceil(rows / 2));
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [sum, setSum] = useState('');
  const [hintShown, setHintShown] = useState(false);
  const [wrong, setWrong] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  const q = rows - split;
  const ids = { p1: useId(), p2: useId(), sum: useId() };
  const move = (d: number) => {
    if (fixedSplit != null || solved || locked) return;
    setSplit((s) => Math.min(rows - 1, Math.max(1, s + d)));
    setWrong([]);
  };
  const check = () => {
    if (solved || locked) return;
    const w: string[] = [];
    if (Number(p1) !== split * cols || p1 === '') w.push('p1');
    if (Number(p2) !== q * cols || p2 === '') w.push('p2');
    if (Number(sum) !== rows * cols || sum === '') w.push('sum');
    setWrong(w);
    if (!w.length) {
      setSolved(true);
      audio.play('correct');
      onDone(hintShown ? 'hint' : 'independent', split);
    }
  };
  const field = (id: string, label: string, v: string, set: (s: string) => void, key: string) => (
    <div className="math-ltr flex items-center justify-end gap-2">
      <label htmlFor={id} className="num math-ltr text-xl font-bold">
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        className={`num math-ltr touch-target w-24 rounded-2xl border-4 bg-surface-2 px-2 text-center text-2xl font-extrabold ${wrong.includes(key) ? 'border-dashed border-[color:var(--amber)]' : 'border-[color:var(--accent)]'}`}
        value={v}
        readOnly={solved || locked}
        aria-invalid={wrong.includes(key)}
        onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 3))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            check();
          }
        }}
        data-testid={`split-${key}`}
      />
    </div>
  );
  return (
    <div className="flex flex-col gap-3" data-testid="split-part" data-rows={rows} data-cols={cols} data-split={split}>
      <p className="text-xl font-bold">{prompt}</p>
      {children}
      {renderVisual ? renderVisual(split, solved) : <SplitArray rows={rows} cols={cols} split={split} lightsOff={lightsOff && !solved} label={W.cutAt(split, q, cols)} />}
      {fixedSplit == null && (
        <div className={`flex flex-wrap items-center justify-center gap-2 ${horizontal ? 'math-ltr' : ''}`}>
          <Button onClick={() => move(-1)} disabled={solved || locked || split <= 1} aria-label={horizontal ? W.cutLeft : W.cutUp} data-testid="cut-up">
            {horizontal ? '◀' : '▲'}
          </Button>
          <span
            role="slider"
            tabIndex={0}
            aria-label={W.cut}
            aria-valuemin={1}
            aria-valuemax={rows - 1}
            aria-valuenow={split}
            aria-valuetext={W.cutValue(split, q)}
            aria-readonly={solved}
            className="num touch-target inline-flex items-center rounded-2xl border border-line px-4 text-xl font-bold"
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' || e.key === (horizontal ? 'ArrowLeft' : 'ArrowRight')) {
                e.preventDefault();
                move(-1);
              } else if (e.key === 'ArrowDown' || e.key === (horizontal ? 'ArrowRight' : 'ArrowLeft')) {
                e.preventDefault();
                move(1);
              }
            }}
            data-testid="cut-slider"
          >
            {W.cutValue(split, q)}
          </span>
          <Button onClick={() => move(1)} disabled={solved || locked || split >= rows - 1} aria-label={horizontal ? W.cutRight : W.cutDown} data-testid="cut-down">
            {horizontal ? '▶' : '▼'}
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-2">
        {field(ids.p1, W.partial(split, cols), p1, setP1, 'p1')}
        {field(ids.p2, W.partial(q, cols), p2, setP2, 'p2')}
        {field(ids.sum, W.splitSum(p1 || '?', p2 || '?'), sum, setSum, 'sum')}
      </div>
      <Button variant="primary" onClick={check} disabled={solved || locked} className="self-start" data-testid="split-check">
        {txt(strings.lesson.check, niqqud)}
      </Button>
      <Feedback ok={solved ? true : wrong.length ? false : null} text={solved ? W.splitOk(rows, cols, split, q) : wrong.length ? wrong.map((k) => W.splitWrong[k as keyof typeof W.splitWrong]).join(' · ') : null} />
      {!solved && !hideHint && <HintBox hint={hint} shown={hintShown} onShow={() => setHintShown(true)} niqqud={niqqud} />}
    </div>
  );
}
