import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useApp } from '../app/appContext';
import { strings, txt } from '../content/fullStrings';
import type { Txt } from '../content/he';
import { config } from '../domain/config';
import { maxRoundScore, taskScore, type TaskHelp } from '../domain/structuredRound';
import { Button } from '../ui/Button';
import { GameShell, type DemoFrame, type ShellApi } from './GameShell';

export type { DemoFrame } from './GameShell';

export interface GameApi {
  /** מספר הסבב בביקור הזה (0 – הסבב הראשון) – לזרע ולמשימה הראשונה הקבועה */
  round: number;
  taskIndex: number;
  pair: boolean;
  paused: boolean;
  /** המשימה הנוכחית הושלמה; help קובע את הניקוד המקומי (10/5/0) */
  completeTask(help: TaskHelp): void;
}

/**
 * משחק של משימות מדורגות (משחקי החשיבה, קיפלי מתייעץ, ללמד את קיפלי, חוקרי לוח המאה) על גבי העטיפה האחידה:
 * 10 לפתרון עצמאי, 5 אחרי רמז, 0 לצפייה, וניקוד מתוך 10 × מספר המשימות. במשחק בזוג – ״עכשיו מחליפים תפקידים״ אחרי כל משימה.
 */
export function MiniGame({ game, title, instructions, demo, tasks = config.thinkingGames.tasks, supportsPair = true, center = 'lab', centerLabel, children }: { game: string; title: Txt; instructions: string; demo: DemoFrame[]; tasks?: number; supportsPair?: boolean; center?: string; centerLabel?: Txt; children(api: GameApi): ReactNode }) {
  const { envelope } = useApp();
  const G = strings.games;
  const niqqud = envelope!.profile.preferences.niqqud;
  const [taskIndex, setTaskIndex] = useState(0);
  const [helps, setHelps] = useState<TaskHelp[]>([]);
  const [swap, setSwap] = useState(false);
  const max = maxRoundScore(tasks);
  const scoreNow = helps.reduce((s, h) => s + taskScore(h), 0);

  const onStart = useCallback(() => {
    setTaskIndex(0);
    setHelps([]);
    setSwap(false);
  }, []);

  return (
    <GameShell
      game={game}
      title={title}
      instructions={instructions}
      demo={demo}
      bestMax={max}
      supportsPair={supportsPair}
      center={center}
      centerLabel={centerLabel ?? G.backToLab}
      onStart={onStart}
      hud={
        <p className="num text-lg font-bold" aria-label={G.scoreLabel}>
          {G.score(scoreNow, max)}
        </p>
      }
      endDetails={() => (
        <ul className="flex flex-col gap-1 text-lg" aria-label={G.taskScores}>
          {helps.map((h, i) => (
            <li key={i}>{G.taskLine(i + 1, taskScore(h), h)}</li>
          ))}
        </ul>
      )}
    >
      {(shell) => <Tasks shell={shell} tasks={tasks} taskIndex={taskIndex} setTaskIndex={setTaskIndex} helps={helps} setHelps={setHelps} swap={swap} setSwap={setSwap} niqqud={niqqud} render={children} />}
    </GameShell>
  );
}

function Tasks({ shell, tasks, taskIndex, setTaskIndex, helps, setHelps, swap, setSwap, niqqud, render }: { shell: ShellApi; tasks: number; taskIndex: number; setTaskIndex(i: number): void; helps: TaskHelp[]; setHelps(h: TaskHelp[]): void; swap: boolean; setSwap(v: boolean): void; niqqud: boolean; render(api: GameApi): ReactNode }) {
  const G = strings.games;
  const { pair, paused, round, finish } = shell;
  const completeTask = useCallback(
    (help: TaskHelp) => {
      if (helps.length >= tasks) return;
      const all = [...helps, help];
      setHelps(all);
      if (all.length >= tasks) finish({ score: all.reduce((s, h) => s + taskScore(h), 0), max: maxRoundScore(tasks), mathTasks: all.length });
      else if (pair) setSwap(true);
      else setTaskIndex(all.length);
    },
    [helps, tasks, pair, finish, setHelps, setSwap, setTaskIndex],
  );
  const api = useMemo<GameApi>(() => ({ round, taskIndex, pair, paused, completeTask }), [round, taskIndex, pair, paused, completeTask]);

  if (swap)
    return (
      <section className="glass flex flex-col items-center gap-4 p-6 text-center" data-testid="swap">
        <h2 className="text-2xl font-extrabold text-glow-amber">{txt(G.swap, niqqud)}</h2>
        <p className="text-lg">{helps.length % 2 === 0 ? G.roles(G.playerA, G.playerB) : G.roles(G.playerB, G.playerA)}</p>
        <Button
          variant="primary"
          autoFocus
          onClick={() => {
            setTaskIndex(helps.length);
            setSwap(false);
          }}
        >
          {G.swapContinue}
        </Button>
      </section>
    );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3 text-base">
        <span className="rounded-full border border-line px-3 py-1 font-bold" data-testid="task-of">
          {G.taskOf(taskIndex + 1, tasks)}
        </span>
        {pair && <span className="rounded-full border border-[color:var(--violet)] px-3 py-1">{taskIndex % 2 === 0 ? G.roles(G.playerA, G.playerB) : G.roles(G.playerB, G.playerA)}</span>}
      </div>
      {render(api)}
    </>
  );
}
