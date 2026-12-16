import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useApp } from '../../app/appContext';
import { strings } from '../../content/fullStrings';
import { ltr } from '../../content/he';
import { buildStory, TEMPLATES } from '../../content/stories';
import { config } from '../../domain/config';
import { createRng, type Rng } from '../../domain/rng';
import { audio } from '../../services/audioService';
import { Button } from '../../ui/Button';
import { MiniGame, type GameApi } from '../MiniGame';
import { TaskControls } from '../TaskControls';
import { useTaskHelp } from '../useTaskHelp';
import { clueHolds, missingFactorPuzzle, storyMatchOptions, twoCluePuzzle, type TwoClueClue } from './logic';

type Place = 'tens' | 'ones';

/** מנעול ספרות: שתי ספרות, כל אחת spinbutton (חצים למעלה/למטה) עם כפתורי הגדלה והקטנה */
function DigitLock({ value, onChange, disabled }: { value: number; onChange(v: number): void; disabled: boolean }) {
  const D = strings.detectives;
  const digits: Record<Place, number> = { tens: Math.floor(value / 10) % 10, ones: value % 10 };
  const set = (place: Place, d: number) => {
    const nd = (d + 10) % 10;
    onChange(place === 'tens' ? nd * 10 + digits.ones : digits.tens * 10 + nd);
  };
  return (
    <div className="math-ltr flex justify-center gap-3" role="group" aria-label={`${D.lock}. ${D.value(value)}`} data-testid="lock">
      {(['tens', 'ones'] as const).map((place) => (
        <div key={place} className="flex flex-col items-center gap-1">
          <Button onClick={() => set(place, digits[place] + 1)} disabled={disabled} aria-label={D.up(place)} data-testid={`${place}-up`}>
            <ChevronUp aria-hidden="true" />
          </Button>
          <span
            role="spinbutton"
            tabIndex={disabled ? -1 : 0}
            aria-label={D.digit(place, digits[place])}
            aria-valuemin={0}
            aria-valuemax={9}
            aria-valuenow={digits[place]}
            className="num flex h-16 w-14 items-center justify-center rounded-2xl border-4 border-[color:var(--amber)] bg-surface-2 text-4xl font-extrabold"
            onKeyDown={(e) => {
              if (disabled) return;
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                set(place, digits[place] + 1);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                set(place, digits[place] - 1);
              } else if (/^\d$/.test(e.key)) {
                e.preventDefault();
                set(place, Number(e.key));
              }
            }}
            data-testid={`${place}-digit`}
          >
            {digits[place]}
          </span>
          <Button onClick={() => set(place, digits[place] - 1)} disabled={disabled} aria-label={D.down(place)} data-testid={`${place}-down`}>
            <ChevronDown aria-hidden="true" />
          </Button>
        </div>
      ))}
    </div>
  );
}

type DetTask =
  | { level: 1; known: number; product: number; slot: 'left' | 'right'; answer: number }
  | { level: 2; text: string; a: number; b: number; options: ReturnType<typeof storyMatchOptions> }
  | { level: 3; clues: TwoClueClue[]; answer: number };

function detectiveRound(rng: Rng): DetTask[] {
  const m = missingFactorPuzzle(rng);
  const multiplyTemplates = TEMPLATES.filter((t) => t.kind === 'multiply');
  const t = rng.pick(multiplyTemplates);
  const a = rng.int(3, 9);
  const b = t.fixedB ?? rng.int(3, 9);
  const story = buildStory(t.id, a, b);
  const p3 = twoCluePuzzle(rng);
  return [
    { level: 1, known: m.known, product: m.product, slot: m.slot, answer: m.solutions[0]! },
    { level: 2, text: story.text, a, b, options: storyMatchOptions(a, b, rng) },
    { level: 3, clues: p3.clues, answer: p3.answer },
  ];
}

function clueText(c: TwoClueClue): string {
  const C = strings.detectives.clue;
  switch (c.kind) {
    case 'multiple_of':
      return C.multiple_of(c.value);
    case 'between':
      return C.between(c.value, c.value2 ?? c.value);
    case 'even':
      return C.even;
    case 'odd':
      return C.odd;
    case 'ends_with':
      return C.ends_with(c.value);
  }
}

function DetectiveTaskView({ task, api, niqqud }: { task: DetTask; api: GameApi; niqqud: boolean }) {
  const D = strings.detectives;
  const help = useTaskHelp();
  const [lock, setLock] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [solved, setSolved] = useState(false);
  const [checked, setChecked] = useState<number | null>(null);
  const [wrongOpts, setWrongOpts] = useState<string[]>([]);
  const disabled = solved || help.viewed || api.paused;

  const tryOpen = () => {
    if (disabled || task.level === 2) return;
    if (lock === task.answer) {
      setSolved(true);
      setMsg(D.opened);
      audio.play('correct');
    } else setMsg(D.stuck);
  };

  const hint = task.level === 1 ? D.hint1(task.known) : task.level === 2 ? D.hint2 : D.hint3;
  const solution = task.level === 2 ? D.pickExpr(`${task.a} × ${task.b}`) : D.solution(task.answer);

  return (
    <section className="glass flex flex-col gap-3 p-4" data-testid="detective-task" data-level={task.level} data-answer={task.level === 2 ? 'times' : task.answer}>
      <p className="text-base text-ink-muted">{strings.games.level(task.level)}</p>
      <h2 className="text-xl font-extrabold">{task.level === 1 ? D.t1 : task.level === 2 ? D.t2 : D.t3}</h2>

      {task.level === 1 && (
        <p className="rounded-2xl border-2 border-[color:var(--amber)] p-4 text-center text-3xl font-extrabold" data-testid="evidence">
          {ltr(task.slot === 'left' ? `□ × ${task.known} = ${task.product}` : `${task.known} × □ = ${task.product}`)}
        </p>
      )}

      {task.level === 2 && (
        <>
          <p className="rounded-2xl border-2 border-[color:var(--amber)] p-4 text-xl" data-testid="evidence">
            {task.text}
          </p>
          <div role="group" aria-label={D.t2} className="flex flex-col gap-2">
            {task.options.map((o) => (
              <Button
                key={o.id}
                variant={solved && o.id === 'times' ? 'primary' : 'secondary'}
                disabled={disabled && !(solved && o.id === 'times')}
                aria-pressed={solved && o.id === 'times'}
                onClick={() => {
                  if (disabled) return;
                  if (o.id === 'times') {
                    setSolved(true);
                    setMsg(D.opened);
                    audio.play('correct');
                  } else {
                    setWrongOpts((w) => [...w, o.id]);
                    setMsg(D.wrongExpr);
                  }
                }}
                data-choice={o.id}
              >
                {D.pickExpr(o.expr)}
                {wrongOpts.includes(o.id) && <span className="sr-only"> – {D.stuck}</span>}
              </Button>
            ))}
          </div>
        </>
      )}

      {task.level === 3 && (
        <ul className="grid gap-2 sm:grid-cols-3" aria-label={D.t3} data-testid="evidence">
          {task.clues.map((c, i) => (
            <li key={i} className="flex flex-col gap-1 rounded-2xl border-2 border-[color:var(--amber)] p-3 text-lg font-bold">
              {clueText(c)}
              {checked !== null && <span className={`text-base ${clueHolds(c, checked) ? 'text-[color:var(--emerald)]' : ''}`}>{`${checked}: ${clueHolds(c, checked) ? D.holds : D.fails}`}</span>}
            </li>
          ))}
        </ul>
      )}

      {task.level !== 2 && (
        <>
          <DigitLock value={lock} onChange={(v) => setLock(Math.min(v, config.detectives.lockMax))} disabled={disabled} />
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={tryOpen} disabled={disabled} data-testid="open-lock">
              {D.open}
            </Button>
            {task.level === 3 && (
              <Button onClick={() => setChecked(lock)} disabled={disabled} data-testid="check-clues">
                {D.checkClues}
              </Button>
            )}
          </div>
        </>
      )}

      <p className="min-h-[1.75rem] text-center text-lg font-bold" role="status" aria-live="polite">
        {msg}
      </p>
      <TaskControls hintText={hint} solutionText={solution} state={help} solved={solved} onNext={() => api.completeTask(help.help)} niqqud={niqqud} last={api.taskIndex === config.thinkingGames.tasks - 1} />
    </section>
  );
}

function Game({ api, niqqud }: { api: GameApi; niqqud: boolean }) {
  const tasks = useMemo(() => detectiveRound(createRng()), []);
  return <DetectiveTaskView key={api.taskIndex} task={tasks[api.taskIndex]!} api={api} niqqud={niqqud} />;
}

/** בלשי המספרים (סעיף 9.3.8) */
export function NumberDetectives() {
  const { envelope } = useApp();
  const niqqud = envelope!.profile.preferences.niqqud;
  const D = strings.detectives;
  return (
    <MiniGame game="numberDetectives" title={D.title} instructions={D.instructions} demo={[{ caption: D.demo[0]! }, { caption: D.demo[1]!, visual: { k: 'array', rows: 7, cols: 6 } }, { caption: D.demo[2]! }]}>
      {(api) => <Game key={api.round} api={api} niqqud={niqqud} />}
    </MiniGame>
  );
}
