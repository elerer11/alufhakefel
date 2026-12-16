import { strings, txt } from '../content/fullStrings';
import type { useTaskHelp } from './useTaskHelp';
import { Button } from '../ui/Button';

/** רמז, ״להראות את הפתרון״ ו״למשימה הבאה״ – אחידים בכל משחקי החשיבה */
export function TaskControls({ hintText, solutionText, state, solved, onNext, niqqud, last }: { hintText: string; solutionText: string; state: ReturnType<typeof useTaskHelp>; solved: boolean; onNext(): void; niqqud: boolean; last: boolean }) {
  const G = strings.games;
  return (
    <div className="flex flex-col gap-2">
      {state.hint && !solved && (
        <p className="rounded-2xl border border-dashed border-[color:var(--amber)] p-3 text-lg" role="note">
          {hintText}
        </p>
      )}
      {state.viewed && (
        <p className="rounded-2xl border border-line p-3 text-lg" role="status">
          {solutionText} · {G.solutionShown}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {!solved && !state.viewed && !state.hint && (
          <Button variant="ghost" onClick={state.showHint} data-testid="hint">
            {txt(strings.lesson.hint, niqqud)}
          </Button>
        )}
        {!solved && !state.viewed && (
          <Button variant="ghost" onClick={state.view} data-testid="show-solution">
            {G.showSolution}
          </Button>
        )}
        {(solved || state.viewed) && (
          <Button variant="primary" onClick={onNext} autoFocus data-testid="next-task">
            {last ? G.finish : txt(G.nextTask, niqqud)}
          </Button>
        )}
      </div>
    </div>
  );
}
