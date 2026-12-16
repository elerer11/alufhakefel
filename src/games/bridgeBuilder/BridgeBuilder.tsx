import { useMemo, useState } from 'react';
import { useApp } from '../../app/appContext';
import { strings } from '../../content/fullStrings';
import { ACHIEVEMENT_TITLES } from '../../content/feedback';
import { config } from '../../domain/config';
import { recordVerifiedDecomposition, splitDecomposition } from '../../domain/decompositions';
import { createRng } from '../../domain/rng';
import { reducedMotion } from '../../ui/motion';
import { SplitWidget } from '../../lab/parts';
import { Kifli } from '../../ui/Kifli';
import { kifliLook } from '../../ui/kifliLook';
import { MiniGame, type GameApi } from '../MiniGame';
import { TaskControls } from '../TaskControls';
import { useTaskHelp } from '../useTaskHelp';
import { bridgeRound, type BridgeTask } from './logic';

/** הגשר: rows מקטעים משמאל לימין, בכל אחד cols אורות; סוגריים מתחת לכל חלק מחברים אותו לתרגיל */
function BridgeSvg({ t, split, solved, lightsOff }: { t: BridgeTask; split: number; solved: boolean; lightsOff: boolean }) {
  const seg = 34;
  const light = 9;
  const gap = 4;
  const cut = 12;
  const W = t.rows * seg + cut + 20;
  const lightsH = t.cols * (light + gap);
  const H = lightsH + 70;
  const sx = (i: number) => 10 + i * seg + (i >= split ? cut : 0);
  const lit = !lightsOff || solved;
  const brace = (x1: number, x2: number, color: string, text: string) => (
    <g>
      <path d={`M ${x1} ${lightsH + 26} Q ${x1} ${lightsH + 36} ${(x1 + x2) / 2} ${lightsH + 36} Q ${x2} ${lightsH + 36} ${x2} ${lightsH + 26}`} fill="none" stroke={color} strokeWidth={3} />
      <text x={(x1 + x2) / 2} y={lightsH + 58} textAnchor="middle" fontSize={15} fontWeight={800} fill="var(--ink)" fontFamily="var(--font-mono)">
        {text}
      </text>
    </g>
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="math-ltr mx-auto block w-full max-w-[30rem]" role="img" aria-label={`${strings.bridge.segments(t.rows, t.cols, split)}${lightsOff && !solved ? `. ${strings.bridge.lightsOff}` : ''}`} data-testid="bridge-svg">
      {Array.from({ length: t.rows }, (_, i) => (
        <g key={i}>
          <rect x={sx(i)} y={4} width={seg - 4} height={lightsH + 10} rx={6} fill="var(--surface-2)" stroke={i < split ? 'var(--cyan-2)' : 'var(--violet)'} strokeWidth={2} />
          {Array.from({ length: t.cols }, (_, k) => (
            <circle key={k} cx={sx(i) + (seg - 4) / 2} cy={12 + k * (light + gap) + light / 2} r={light / 2} fill={lit ? (i < split ? 'var(--cyan-2)' : 'var(--violet)') : 'none'} stroke="var(--ink)" strokeOpacity={0.4} />
          ))}
        </g>
      ))}
      <line x1={sx(split) - cut / 2 - 2} x2={sx(split) - cut / 2 - 2} y1={0} y2={lightsH + 18} stroke="var(--amber)" strokeWidth={3} strokeDasharray="6 4" />
      {brace(sx(0), sx(split - 1) + seg - 4, 'var(--cyan-2)', `${split} × ${t.cols}`)}
      {brace(sx(split), sx(t.rows - 1) + seg - 4, 'var(--violet)', `${t.rows - split} × ${t.cols}`)}
    </svg>
  );
}

function BridgeTaskView({ task, api, niqqud }: { task: BridgeTask; api: GameApi; niqqud: boolean }) {
  const B = strings.bridge;
  const { envelope, update, clock } = useApp();
  const p = envelope!.profile;
  const still = reducedMotion(p.preferences.calm, p.preferences.reducedMotion);
  const help = useTaskHelp();
  const [solvedSplit, setSolvedSplit] = useState<number | null>(null);
  const solved = solvedSplit !== null;
  const exampleSplit = task.fixedSplit ?? (task.rows > 5 ? 5 : Math.ceil(task.rows / 2));
  const prompt = task.level === 1 ? B.fixed(task.fixedSplit!, task.rows - task.fixedSplit!) : task.level === 2 ? B.choose : B.predict;

  return (
    <section className="glass flex flex-col gap-3 p-4" data-testid="bridge-task" data-level={task.level} data-rows={task.rows} data-cols={task.cols}>
      <p className="text-base text-ink-muted">{strings.games.level(task.level)}</p>
      <h2 className="text-xl font-extrabold">{B.task(task.rows, task.cols)}</h2>
      <SplitWidget
        prompt={prompt}
        rows={task.rows}
        cols={task.cols}
        hint={B.hint(exampleSplit, task.cols)}
        fixedSplit={task.fixedSplit}
        initialSplit={task.fixedSplit ?? Math.max(1, Math.floor(task.rows / 2))}
        lightsOff={task.lightsOff}
        horizontal
        hideHint
        locked={help.viewed || api.paused}
        niqqud={niqqud}
        renderVisual={(split, ok) => <BridgeSvg t={task} split={split} solved={ok} lightsOff={task.lightsOff} />}
        onDone={(_h, split) => {
          setSolvedSplit(split);
          if (!api.pair) {
            update((e) => {
              recordVerifiedDecomposition(e, splitDecomposition(task.rows, task.cols, split), { now: clock.now(), achievementTitle: (a) => ACHIEVEMENT_TITLES[a] });
            });
          }
        }}
      />
      {solved && (
        <div className="flex items-center gap-3" role="status" data-testid="bridge-crossed">
          <div className={still ? '' : 'kifli-cross'}>
            <Kifli {...kifliLook(p)} pose="happy" size={56} decorative />
          </div>
          <p className="text-xl font-bold text-glow-amber">{still ? B.arrived : B.crossed}</p>
        </div>
      )}
      <TaskControls hintText={B.hint(exampleSplit, task.cols)} solutionText={B.solution(exampleSplit, task.rows - exampleSplit, task.cols)} state={help} solved={solved} onNext={() => api.completeTask(help.help)} niqqud={niqqud} last={api.taskIndex === config.thinkingGames.tasks - 1} />
    </section>
  );
}

function Game({ api, niqqud }: { api: GameApi; niqqud: boolean }) {
  const tasks = useMemo(() => bridgeRound(createRng(), api.round === 0), [api.round]);
  return <BridgeTaskView key={`${api.round}:${api.taskIndex}`} task={tasks[api.taskIndex]!} api={api} niqqud={niqqud} />;
}

/** גשר הכפל (סעיף 9.3.7) */
export function BridgeBuilder() {
  const { envelope } = useApp();
  const niqqud = envelope!.profile.preferences.niqqud;
  const B = strings.bridge;
  return (
    <MiniGame
      game="bridgeBuilder"
      title={B.title}
      instructions={B.instructions}
      demo={[
        { caption: B.demo[0]!, visual: { k: 'array', rows: 7, cols: 8 } },
        { caption: B.demo[1]!, visual: { k: 'split', rows: 7, cols: 8, at: 5 } },
        { caption: B.demo[2]!, visual: { k: 'split', rows: 7, cols: 8, at: 5 } },
      ]}
    >
      {(api) => <Game key={api.round} api={api} niqqud={niqqud} />}
    </MiniGame>
  );
}
