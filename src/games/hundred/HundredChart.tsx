import { useMemo, useRef, useState } from 'react';
import { useApp } from '../../app/appContext';
import { strings } from '../../content/fullStrings';
import { joinHe } from '../../content/format';
import { config } from '../../domain/config';
import { createRng } from '../../domain/rng';
import { audio } from '../../services/audioService';
import { Button } from '../../ui/Button';
import { MiniGame, type GameApi } from '../MiniGame';
import { gridMove } from '../memory/logic';
import { TaskControls } from '../TaskControls';
import { useTaskHelp } from '../useTaskHelp';
import { commonMultiples, diffSelection, hundredRound, multiplesUpTo100, patternQuestion, tablesContaining, type HundredRound, type PatternId } from './logic';

const H = strings.hundred;
const NUMS = Array.from({ length: 100 }, (_, i) => i + 1);

function patternText(id: PatternId, base: number) {
  const t = H.patterns[id];
  return typeof t === 'function' ? t(base) : t;
}

/** לוח המאה: 100 כפתורי מתג עם מוקד נודד (Tab אחד), חצים לתנועה ו־Enter לצביעה */
function Grid({ selected, onToggle, marks, disabled }: { selected: number[]; onToggle(n: number): void; marks?: { a: number; b: number }; disabled: boolean }) {
  const [focus, setFocus] = useState(0);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  return (
    <div className="math-ltr grid grid-cols-10 gap-[2px] sm:gap-1" role="group" aria-label={H.grid} data-testid="hundred-grid">
      {NUMS.map((n, i) => {
        const on = selected.includes(n);
        const ma = marks && n % marks.a === 0;
        const mb = marks && n % marks.b === 0;
        const markText = `${ma ? H.markOf(marks!.a) : ''}${mb ? H.markOf(marks!.b) : ''}`;
        return (
          <button
            key={n}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            tabIndex={i === focus ? 0 : -1}
            aria-pressed={on}
            aria-label={H.cell(n, on, markText)}
            disabled={disabled}
            onFocus={() => setFocus(i)}
            onClick={() => onToggle(n)}
            onKeyDown={(e) => {
              const to = gridMove(i, e.key, 100, 10, false);
              if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
                e.preventDefault();
                setFocus(to);
                refs.current[to]?.focus();
              }
            }}
            className={`num relative flex aspect-square min-h-7 items-center justify-center rounded-md text-xs font-bold sm:text-base ${on ? 'bg-accent text-accent-ink' : 'bg-surface-2'}`}
            data-n={n}
          >
            {ma && <span className="absolute inset-x-0 top-0 h-1 rounded-t-md bg-[color:var(--violet)]" aria-hidden="true" />}
            {mb && <span className="absolute bottom-0.5 h-1.5 w-1.5 rounded-full bg-[color:var(--amber)]" aria-hidden="true" />}
            {n}
          </button>
        );
      })}
    </div>
  );
}

function TaskView({ round, api, niqqud }: { round: HundredRound; api: GameApi; niqqud: boolean }) {
  const help = useTaskHelp();
  const [rng] = useState(() => createRng());
  const t = api.taskIndex;
  const [selected, setSelected] = useState<number[]>([]);
  const [stage, setStage] = useState<'color' | 'pattern'>('color');
  const [solved, setSolved] = useState(false);
  const [msg, setMsg] = useState('');
  const [wrongPatterns, setWrongPatterns] = useState<PatternId[]>([]);
  const q = useMemo(() => patternQuestion(round.base, rng), [round.base, rng]);
  const [a, b] = round.common;
  const expected = t === 0 ? multiplesUpTo100(round.base) : t === 1 ? commonMultiples(a, b) : [];
  const example = NUMS.find((n) => tablesContaining(n).length >= round.tablesNeeded)!;
  const shown = help.viewed ? (t === 2 ? [example] : expected) : selected;
  const disabled = solved || help.viewed || api.paused || stage === 'pattern';

  const toggle = (n: number) => {
    setMsg('');
    if (t === 2) setSelected((s) => (s[0] === n ? [] : [n]));
    else setSelected((s) => (s.includes(n) ? s.filter((x) => x !== n) : [...s, n]));
  };

  const check = () => {
    if (t === 2) {
      const n = selected[0];
      if (n === undefined) return setMsg(H.selectOne);
      const tables = tablesContaining(n);
      if (tables.length >= round.tablesNeeded) {
        setSolved(true);
        audio.play('correct');
        setMsg(H.inTables(n, joinHe(tables.map(String))));
      } else setMsg(H.notEnough(n, round.tablesNeeded, tables.length));
      return;
    }
    const d = diffSelection(selected, expected);
    if (!d.missed.length && !d.extra.length) {
      audio.play('correct');
      if (t === 0) {
        setStage('pattern');
        setMsg(H.allColored);
      } else {
        setSolved(true);
        setMsg(H.commonRight(joinHe(expected.map(String))));
      }
      return;
    }
    const parts = [d.missed.length ? H.missedCount(d.missed.length) : '', d.extra.length ? H.extra(joinHe(d.extra.map(String))) : ''];
    setMsg(parts.filter(Boolean).join(' '));
  };

  const title = t === 0 ? H.t1(round.base) : t === 1 ? H.t2(a, b) : H.t3(round.tablesNeeded);
  const hint = t === 0 ? H.hint1(round.base) : t === 1 ? H.hint2(a, b) : H.hint3;
  const solution = t === 0 ? `${H.solution1(round.base)} ${patternText(q.correct, round.base)}.` : t === 1 ? H.solution2(joinHe(expected.map(String))) : H.solution3(example, joinHe(tablesContaining(example).map(String)));

  return (
    <section className="glass flex flex-col gap-3 p-4" data-testid="hundred-task" data-task={t} data-expected={expected.join(',')} data-pattern={q.correct} data-example={example}>
      <h2 className="text-xl font-extrabold">{title}</h2>
      {t === 1 && <p className="text-base">{H.legend(a, b)}</p>}
      <Grid selected={shown} onToggle={toggle} marks={t === 1 ? { a, b } : undefined} disabled={disabled} />
      <p className="text-base text-ink-muted" data-testid="hundred-count">
        {H.count(shown.length)}
      </p>
      {stage === 'color' && !solved && !help.viewed && (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={check} data-testid="hundred-check">
            {H.check}
          </Button>
          <Button variant="ghost" onClick={() => setSelected([])}>
            {H.clear}
          </Button>
        </div>
      )}
      {t === 0 && stage === 'pattern' && !help.viewed && (
        <section className="flex flex-col gap-2" data-testid="hundred-pattern">
          <h3 className="text-lg font-bold">{H.t1q}</h3>
          {q.options.map((id) => (
            <Button
              key={id}
              disabled={solved || wrongPatterns.includes(id)}
              className={wrongPatterns.includes(id) ? 'line-through' : ''}
              onClick={() => {
                if (id === q.correct) {
                  setSolved(true);
                  audio.play('correct');
                  setMsg(H.patternRight);
                } else {
                  setWrongPatterns((w) => [...w, id]);
                  setMsg(H.patternWrong);
                }
              }}
              data-choice={id}
            >
              {patternText(id, round.base)}
            </Button>
          ))}
        </section>
      )}
      <p role="status" className="min-h-7 text-lg font-bold" data-testid="hundred-feedback">
        {msg}
      </p>
      <TaskControls hintText={hint} solutionText={solution} state={help} solved={solved} onNext={() => api.completeTask(help.help)} niqqud={niqqud} last={api.taskIndex === config.thinkingGames.tasks - 1} />
    </section>
  );
}

function Game({ api, niqqud }: { api: GameApi; niqqud: boolean }) {
  const round = useMemo(() => hundredRound(createRng(), api.round === 0, config.hundredChart), [api.round]);
  return <TaskView key={api.taskIndex} round={round} api={api} niqqud={niqqud} />;
}

/** חוקרי לוח המאה (סעיף 9.2.5) */
export function HundredChart() {
  const { envelope } = useApp();
  const niqqud = envelope!.profile.preferences.niqqud;
  return (
    <MiniGame game="hundred" title={H.title} instructions={H.instructions} demo={H.demo.map((caption) => ({ caption }))} supportsPair={false} center="practice" centerLabel={strings.practice.back}>
      {(api) => <Game key={api.round} api={api} niqqud={niqqud} />}
    </MiniGame>
  );
}
