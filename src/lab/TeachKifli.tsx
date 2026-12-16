import { useMemo, useState } from 'react';
import { ArrowUp, X } from 'lucide-react';
import { useApp } from '../app/appContext';
import { navigate, type Route } from '../app/router';
import { strings, txt } from '../content/fullStrings';
import { ltr } from '../content/he';
import { ACHIEVEMENT_TITLES } from '../content/feedback';
import { config } from '../domain/config';
import { parseDecompositionKey, type Decomposition } from '../domain/decompositions';
import { createRng } from '../domain/rng';
import { buildTeachTask, kifliTries, recordTaught, teachCandidates, type KifliTry, type TeachCard, type TeachTask } from '../domain/teachKifli';
import { audio } from '../services/audioService';
import { Button } from '../ui/Button';
import { Kifli } from '../ui/Kifli';
import { kifliLook } from '../ui/kifliLook';
import { ArrayGrid } from '../ui/MathVisuals';
import { MiniGame, type GameApi } from '../games/MiniGame';
import { TaskControls } from '../games/TaskControls';
import { useTaskHelp } from '../games/useTaskHelp';

function AnchorStep({ task, api, niqqud }: { task: TeachTask; api: GameApi; niqqud: boolean }) {
  const T = strings.teach;
  const help = useTaskHelp();
  const [picked, setPicked] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string[]>([]);
  const solved = picked !== null;
  const correct = task.anchorOptions.find((o) => o.correct)!;
  return (
    <section className="glass flex flex-col gap-3 p-4" data-testid="teach-anchor">
      <h2 className="text-xl font-extrabold">{T.step1}</h2>
      <div role="group" aria-label={T.step1} className="flex flex-col gap-2">
        {task.anchorOptions.map((o) => (
          <Button
            key={o.id}
            variant={picked === o.id ? 'primary' : 'secondary'}
            aria-pressed={picked === o.id}
            disabled={(solved && picked !== o.id) || help.viewed || api.paused}
            onClick={() => {
              if (solved) return;
              if (o.correct) {
                setPicked(o.id);
                audio.play('correct');
              } else setWrong((w) => [...w, o.id]);
            }}
            data-anchor={o.correct ? 'right' : 'wrong'}
          >
            {T.anchor(o.rows, o.cols)}
          </Button>
        ))}
      </div>
      <p className="text-lg" role="status" aria-live="polite">
        {solved ? T.anchor(correct.rows, correct.cols) : wrong.length ? T.anchorWrong(task.d.cols) : ''}
      </p>
      <TaskControls hintText={T.hint1} solutionText={T.anchor(correct.rows, correct.cols)} state={help} solved={solved} onNext={() => api.completeTask(help.viewed ? 'viewed' : help.hint || wrong.length ? 'hint' : 'independent')} niqqud={niqqud} last={false} />
    </section>
  );
}

function MarkStep({ task, api, niqqud }: { task: TeachTask; api: GameApi; niqqud: boolean }) {
  const T = strings.teach;
  const help = useTaskHelp();
  const minus = task.d.parts.some((p) => p.sign < 0);
  const anchorRows = task.d.parts[0]!.r;
  const [marked, setMarked] = useState<number[]>([]);
  const [solved, setSolved] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const k = task.markRows.length;
  const check = () => {
    const ok = marked.length === k && (minus ? true : task.markRows.every((r) => marked.includes(r)));
    if (ok) {
      setSolved(true);
      setWrong(false);
      audio.play('correct');
    } else {
      setWrong(true);
      setMistakes((m) => m + 1);
    }
  };
  return (
    <section className="glass flex flex-col gap-3 p-4" data-testid="teach-mark">
      <h2 className="text-xl font-extrabold">{minus ? T.step2minus(k) : T.step2plus(k)}</h2>
      <div className="flex flex-col gap-1" role="group" aria-label={minus ? T.step2minus(k) : T.step2plus(k)}>
        {Array.from({ length: task.drawnRows }, (_, r) => {
          const inAnchor = !minus && r < anchorRows;
          const on = marked.includes(r) || (solved && minus === false && task.markRows.includes(r));
          return (
            <button
              key={r}
              type="button"
              aria-pressed={on}
              aria-label={T.row(r + 1, on, inAnchor)}
              disabled={solved || help.viewed || api.paused}
              onClick={() => setMarked((m) => (m.includes(r) ? m.filter((x) => x !== r) : [...m, r]))}
              className={`touch-target flex items-center justify-center rounded-xl border-2 px-2 ${on ? 'border-[color:var(--amber)] bg-[color:var(--amber)]/20' : inAnchor ? 'border-[color:var(--cyan-2)]' : 'border-line'}`}
              data-row={r}
              data-mark={task.markRows.includes(r) ? 'yes' : 'no'}
            >
              <ArrayGrid rows={1} cols={task.d.cols} size={14} label="" color={inAnchor ? 'var(--cyan-2)' : 'var(--violet)'} />
            </button>
          );
        })}
      </div>
      <Button variant="primary" onClick={check} disabled={solved || help.viewed || api.paused} className="self-start" data-testid="mark-check">
        {T.markCheck}
      </Button>
      <p className="text-lg" role="status" aria-live="polite">
        {solved ? strings.lesson.correct : wrong ? (minus ? T.markWrongMinus(k) : T.markWrong(k)) : ''}
      </p>
      <TaskControls hintText={T.hint2} solutionText={minus ? T.markWrongMinus(k) : T.markWrong(k)} state={help} solved={solved} onNext={() => api.completeTask(help.viewed ? 'viewed' : help.hint || mistakes ? 'hint' : 'independent')} niqqud={niqqud} last={false} />
    </section>
  );
}

function tryMessage(t: KifliTry, task: TeachTask): string {
  const T = strings.teach;
  if (t.ok) return T.trySuccess(`${task.d.rows} × ${task.d.cols} = ${t.result}`);
  switch (t.kind) {
    case 'empty':
      return T.tryEmpty;
    case 'wrong_card':
      return T.tryWrongCard(t.card.expr, t.kifliResult);
    case 'missing_partial':
      return T.tryMissingPartial(t.kifliResult);
    case 'missing_combine':
      return T.tryMissingCombine(t.partials[0]!, t.partials[1]!);
    case 'combine_too_early':
      return T.tryTooEarly;
  }
}

function CardsStep({ task, api, niqqud, d }: { task: TeachTask; api: GameApi; niqqud: boolean; d: Decomposition }) {
  const T = strings.teach;
  const { envelope, update, clock } = useApp();
  const help = useTaskHelp();
  const [plan, setPlan] = useState<TeachCard[]>([]);
  const [result, setResult] = useState<KifliTry | null>(null);
  const [tries, setTries] = useState(0);
  const solved = !!result?.ok;
  const locked = solved || help.viewed || api.paused;
  const pool = task.cards.filter((c) => !plan.includes(c));
  const runTry = () => {
    const r = kifliTries(task, plan);
    setResult(r);
    setTries((n) => n + 1);
    if (r.ok) {
      audio.play('kifli_cheer');
      update((e) => {
        recordTaught(e, d, { now: clock.now(), achievementTitle: (a) => ACHIEVEMENT_TITLES[a] });
      });
    }
  };
  return (
    <section className="glass flex flex-col gap-3 p-4" data-testid="teach-cards">
      <h2 className="text-xl font-extrabold">{T.step3}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h3 className="text-lg font-bold">{T.cards}</h3>
          <ul className="flex flex-col gap-2">
            {pool.map((c) => (
              <li key={c.id}>
                <Button className="w-full" onClick={() => setPlan((p) => [...p, c])} disabled={locked} aria-label={T.addCard(c.expr)} data-card={c.stepIndex === null ? 'x' : `s${c.stepIndex}`}>
                  <span className="num math-ltr">{c.expr}</span>
                </Button>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-lg font-bold">{T.plan}</h3>
          {plan.length ? (
            <ol className="flex flex-col gap-2" data-testid="plan">
              {plan.map((c, i) => (
                <li key={c.id} className="flex items-center gap-2 rounded-2xl border border-line p-2">
                  <span className="num math-ltr flex-1 text-lg font-bold">{c.expr}</span>
                  <Button variant="ghost" onClick={() => setPlan((p) => (i === 0 ? p : [...p.slice(0, i - 1), c, p[i - 1]!, ...p.slice(i + 1)]))} disabled={locked || i === 0} aria-label={T.moveUp(c.expr)}>
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" onClick={() => setPlan((p) => p.filter((x) => x !== c))} disabled={locked} aria-label={T.removeCard(c.expr)}>
                    <X aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-base text-ink-muted">{T.planEmpty}</p>
          )}
          <Button variant="primary" onClick={runTry} disabled={locked} data-testid="kifli-try">
            {txt(T.kifliTry, niqqud)}
          </Button>
        </div>
      </div>
      <div className="flex items-start gap-3" role="status" aria-live="polite">
        {result && <Kifli {...kifliLook(envelope!.profile)} pose={result.ok ? 'happy' : 'thinking'} size={56} decorative />}
        <p className="text-lg font-bold" data-testid="kifli-result">
          {result ? tryMessage(result, task) : ''}
        </p>
      </div>
      <TaskControls hintText={T.hint3} solutionText={T.solution(task.steps.map((s) => ltr(s.expr)).join(' → '))} state={help} solved={solved} onNext={() => api.completeTask(help.viewed ? 'viewed' : help.hint || tries > 1 ? 'hint' : 'independent')} niqqud={niqqud} last />
    </section>
  );
}

function Game({ api, niqqud, d }: { api: GameApi; niqqud: boolean; d: Decomposition }) {
  const task = useMemo(() => buildTeachTask(d, createRng()), [d]);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xl font-bold">{strings.teach.ask(`${d.rows} × ${d.cols}`)}</p>
      {api.taskIndex === 0 && <AnchorStep task={task} api={api} niqqud={niqqud} />}
      {api.taskIndex === 1 && <MarkStep task={task} api={api} niqqud={niqqud} />}
      {api.taskIndex === 2 && <CardsStep task={task} api={api} niqqud={niqqud} d={d} />}
    </div>
  );
}

/** ללמד את קיפלי (סעיף 6.4): שלושה שלבים – עוגן, סימון בציור, כרטיסי צעדים */
export function TeachKifli({ route }: { route: Route }) {
  const { envelope } = useApp();
  const p = envelope!.profile;
  const niqqud = p.preferences.niqqud;
  const T = strings.teach;
  const candidates = teachCandidates(envelope!.pairs, p.teachKifliStrategies);
  const fromParam = route.params.d ? parseDecompositionKey(route.params.d) : null;
  const chosen = fromParam && candidates.some((c) => c.key === route.params.d) ? fromParam : (candidates[0]?.decomposition ?? null);
  // הדרך נקבעת פעם אחת לביקור – גם אחרי שנרשמה כ״נלמדה״ באמצע הסבב
  const [d] = useState(chosen);
  if (!d) {
    return (
      <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 outline-none">
        <h1 className="text-3xl font-extrabold">{txt(T.title, niqqud)}</h1>
        <p className="text-xl" data-testid="teach-unavailable">
          {T.unavailable}
        </p>
        <Button onClick={() => navigate('lab')}>{txt(strings.lesson.backToLab, niqqud)}</Button>
      </main>
    );
  }
  return (
    <MiniGame game="teachKifli" title={T.title} instructions={T.instructions} tasks={config.thinkingGames.tasks} supportsPair={false} demo={[{ caption: T.demo[0]! }, { caption: T.demo[1]!, visual: { k: 'split', rows: 6, cols: 7, at: 5 } }, { caption: T.demo[2]! }]}>
      {(api) => <Game key={api.round} api={api} niqqud={niqqud} d={d} />}
    </MiniGame>
  );
}
