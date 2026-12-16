import { useMemo, useRef, useState } from 'react';
import { useApp } from '../../app/appContext';
import { strings } from '../../content/fullStrings';
import { joinHe, ltr } from '../../content/he';
import { config } from '../../domain/config';
import { createRng } from '../../domain/rng';
import { audio } from '../../services/audioService';
import { ArrayGrid } from '../../ui/MathVisuals';
import { Button } from '../../ui/Button';
import { MiniGame, type GameApi } from '../MiniGame';
import { TaskControls } from '../TaskControls';
import { useTaskHelp } from '../useTaskHelp';
import { architectRound, checkRectangle, distinctRectangles, type ArchitectTask, type Rect } from './logic';

const CELL = 26;
const GAP = 3;

/** לוח 10×10: לחיצה על משבצת בונה מלבן עד אליה; גרירה מראה תצוגה מקדימה שקופה ובונה בשחרור */
function Board({ side, preview, onPreview, onBuild, disabled, label }: { side: number; preview: Rect; onPreview(r: Rect): void; onBuild(r: Rect): void; disabled: boolean; label: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const size = side * (CELL + GAP);
  const cellAt = (e: React.PointerEvent): Rect | null => {
    const svg = ref.current;
    if (!svg) return null;
    const b = svg.getBoundingClientRect();
    const scale = size / b.width;
    const x = (e.clientX - b.left) * scale;
    const y = (e.clientY - b.top) * scale;
    const cols = Math.min(side, Math.max(1, Math.ceil(x / (CELL + GAP))));
    const rows = Math.min(side, Math.max(1, Math.ceil(y / (CELL + GAP))));
    return { rows, cols };
  };
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${size} ${size}`}
      className="math-ltr mx-auto block w-full max-w-[22rem] touch-none select-none"
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        if (disabled) return;
        const c = cellAt(e);
        if (!c) return;
        dragging.current = true;
        (e.target as Element).setPointerCapture?.(e.pointerId);
        onPreview(c);
      }}
      onPointerMove={(e) => {
        if (disabled) return;
        const c = cellAt(e);
        if (c && (dragging.current || e.pointerType === 'mouse')) onPreview(c);
      }}
      onPointerUp={(e) => {
        if (disabled || !dragging.current) return;
        dragging.current = false;
        const c = cellAt(e);
        if (c) onBuild(c);
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
      data-testid="architect-board"
    >
      {Array.from({ length: side }, (_, r) =>
        Array.from({ length: side }, (_, c) => {
          const inside = r < preview.rows && c < preview.cols;
          return <rect key={`${r}-${c}`} x={c * (CELL + GAP)} y={r * (CELL + GAP)} width={CELL} height={CELL} rx={5} fill={inside ? 'var(--cyan-2)' : 'var(--surface-2)'} fillOpacity={inside ? 0.55 : 1} stroke="var(--ink)" strokeOpacity={0.25} />;
        }),
      )}
    </svg>
  );
}

function ArchitectTaskView({ task, album, setAlbum, api, niqqud }: { task: ArchitectTask; album: Rect[]; setAlbum(f: (a: Rect[]) => Rect[]): void; api: GameApi; niqqud: boolean }) {
  const A = strings.architects;
  const side = config.architects.boardSide;
  const [dims, setDims] = useState<Rect>({ rows: 1, cols: 1 });
  const [found, setFound] = useState<Rect[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [solved, setSolved] = useState(false);
  const help = useTaskHelp();
  const used = dims.rows * dims.cols;
  const k = task.kind === 'find_all' ? task.all.length : 1;
  const disabled = solved || help.viewed || api.paused;

  const build = (r: Rect) => {
    setDims(r);
    if (disabled) return;
    const check = checkRectangle(r, task.n, found, side);
    if (!check.valid) {
      setMsg(A.wrongCount(r.rows, r.cols, task.n));
      return;
    }
    // מלבן תקין לעולם לא נפסל: נכנס לאלבום
    setAlbum((al) => (al.some((x) => x.rows === r.rows && x.cols === r.cols) ? al : [...al, r]));
    if (task.kind === 'build') {
      const same = r.rows === task.target.rows && r.cols === task.target.cols;
      const rotated = r.rows === task.target.cols && r.cols === task.target.rows;
      if (same || rotated) {
        setMsg(same ? A.built(r.rows, r.cols) : A.rotatedOk(r.rows, r.cols));
        setSolved(true);
        audio.play('correct');
      } else setMsg(A.notTarget(r.rows, r.cols));
      return;
    }
    if (task.kind === 'find_one') {
      setMsg(A.built(r.rows, r.cols));
      setSolved(true);
      audio.play('correct');
      return;
    }
    if (check.rotatedOf) {
      setMsg(A.rotated(r.rows, r.cols));
      return;
    }
    if (!check.isNew) {
      setMsg(A.already(r.rows, r.cols));
      return;
    }
    const next = [...found, r];
    setFound(next);
    setMsg(A.built(r.rows, r.cols));
    audio.play('pop');
    if (next.length >= k) {
      setSolved(true);
      audio.play('correct');
    }
  };

  const prompt = task.kind === 'build' ? A.t1(task.target.rows, task.target.cols, task.n) : task.kind === 'find_one' ? A.t2(task.n) : A.t3(task.n, k);
  const hint = task.kind === 'build' ? A.hint1(task.target.rows, task.target.cols) : task.kind === 'find_one' ? A.hint2(task.n) : A.hint3(task.n, found.length, k);
  const solution = A.solution(joinHe((task.kind === 'build' ? [task.target] : task.kind === 'find_all' ? task.all : distinctRectangles(task.n, side).slice(-1)).map((r) => ltr(`${r.rows} × ${r.cols}`))));
  const stepper = (what: 'rows' | 'cols') => {
    const v = dims[what];
    const word = what === 'rows' ? A.rowsWord : A.colsWord;
    return (
      <div className="flex items-center gap-2">
        <Button onClick={() => setDims((d) => ({ ...d, [what]: Math.max(1, v - 1) }))} disabled={disabled || v <= 1} aria-label={A.less(word)} data-testid={`${what}-less`}>
          −
        </Button>
        <span className="num min-w-[7rem] text-center text-lg font-bold" aria-live="polite">
          {what === 'rows' ? A.rowsCtl(v) : A.colsCtl(v)}
        </span>
        <Button onClick={() => setDims((d) => ({ ...d, [what]: Math.min(side, v + 1) }))} disabled={disabled || v >= side} aria-label={A.more(word)} data-testid={`${what}-more`}>
          +
        </Button>
      </div>
    );
  };

  return (
    <section className="glass flex flex-col gap-3 p-4" data-testid="architect-task" data-level={task.level} data-n={task.n} data-target={task.kind === 'build' ? `${task.target.rows}x${task.target.cols}` : task.kind === 'find_all' ? task.all.map((r) => `${r.rows}x${r.cols}`).join(',') : ''}>
      <p className="text-base text-ink-muted">{strings.games.level(task.level)}</p>
      <h2 className="text-xl font-extrabold">{prompt}</h2>
      <div className="grid gap-4 md:grid-cols-[1fr_auto]">
        <Board side={side} preview={dims} onPreview={(r) => !disabled && setDims(r)} onBuild={build} disabled={disabled} label={A.preview(dims.rows, dims.cols)} />
        <div className="flex flex-col gap-3">
          <p className="num text-lg" aria-live="polite">
            {A.preview(dims.rows, dims.cols)}
          </p>
          <p className="num text-lg font-bold">
            {A.used(used)} · {A.remaining(task.n - used)}
          </p>
          {stepper('rows')}
          {stepper('cols')}
          <Button variant="primary" onClick={() => build(dims)} disabled={disabled} data-testid="build">
            {A.build}
          </Button>
        </div>
      </div>
      <p className="min-h-[1.75rem] text-lg font-bold" role="status" aria-live="polite">
        {msg}
      </p>
      {task.kind === 'find_all' && (
        <p className="text-lg" data-testid="found-count">
          {A.foundOf(found.length, k)}
        </p>
      )}
      <section aria-label={A.album} className="flex flex-col gap-2">
        <h3 className="text-lg font-bold">{A.album}</h3>
        {album.length ? (
          <ul className="flex flex-wrap gap-3">
            {album.map((r) => (
              <li key={`${r.rows}x${r.cols}`} className="flex flex-col items-center rounded-xl border border-line p-2">
                <ArrayGrid rows={r.rows} cols={r.cols} size={6} label={strings.w.arrayLabel(r.rows, r.cols)} />
                <span className="num text-base">{ltr(`${r.rows} × ${r.cols}`)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-base text-ink-muted">{A.albumEmpty}</p>
        )}
      </section>
      <TaskControls hintText={hint} solutionText={solution} state={help} solved={solved} onNext={() => api.completeTask(help.help)} niqqud={niqqud} last={api.taskIndex === config.thinkingGames.tasks - 1} />
    </section>
  );
}

function Game({ api, niqqud }: { api: GameApi; niqqud: boolean }) {
  const tasks = useMemo(() => architectRound(createRng(), api.round === 0, config.architects), [api.round]);
  const [album, setAlbum] = useState<Rect[]>([]);
  const task = tasks[api.taskIndex]!;
  return <ArchitectTaskView key={`${api.round}:${api.taskIndex}`} task={task} album={album} setAlbum={setAlbum} api={api} niqqud={niqqud} />;
}

/** אדריכלי החלל (סעיף 9.3.6) */
export function ArrayArchitects() {
  const { envelope } = useApp();
  const niqqud = envelope!.profile.preferences.niqqud;
  const A = strings.architects;
  return (
    <MiniGame
      game="arrayArchitects"
      title={A.title}
      instructions={A.instructions}
      demo={[
        { caption: A.demo[0]!, visual: { k: 'array', rows: 3, cols: 8 } },
        { caption: A.demo[1]!, visual: { k: 'array', rows: 3, cols: 8 } },
        { caption: A.demo[2]!, visual: { k: 'compare', left: [3, 8], right: [4, 6] } },
      ]}
    >
      {(api) => <Game key={api.round} api={api} niqqud={niqqud} />}
    </MiniGame>
  );
}
