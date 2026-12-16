import { useMemo, useState } from 'react';
import { useApp } from '../app/appContext';
import { navigate } from '../app/router';
import { strings, txt } from '../content/fullStrings';
import { config } from '../domain/config';
import { consultRound, type ConsultTask } from '../domain/consults';
import { createRng } from '../domain/rng';
import { audio } from '../services/audioService';
import { Button } from '../ui/Button';
import { Kifli } from '../ui/Kifli';
import { kifliLook } from '../ui/kifliLook';
import { EqualGroups } from '../ui/MathVisuals';
import { MiniGame, type GameApi } from '../games/MiniGame';
import { TaskControls } from '../games/TaskControls';
import { useTaskHelp } from '../games/useTaskHelp';

/** השיעור המתאים לכל סוג טעות */
const LESSON_FOR: Record<ConsultTask['kind'], string> = { correct: 'equal_groups', addition: 'equal_groups', missing_group: 'jumps', extra_group: 'jumps' };

/**
 * משימה אחת: החלטה → בדיקה בציור (בחירה בין ״a ועוד b״ ל־״a קבוצות של b״) → נימוק מתוך שלושה.
 * הנימוק נפתח רק אחרי הבדיקה בציור: התגמול על הסבר שמבוסס על פעולה שנעשתה.
 */
function ConsultTaskView({ task, api, niqqud }: { task: ConsultTask; api: GameApi; niqqud: boolean }) {
  const C = strings.consults;
  const { envelope } = useApp();
  const help = useTaskHelp();
  const [decision, setDecision] = useState<boolean | null>(null);
  const [drawing, setDrawing] = useState<'plus' | 'groups' | null>(null);
  const [drawWrong, setDrawWrong] = useState(false);
  const [reasonWrong, setReasonWrong] = useState<string[]>([]);
  const [reason, setReason] = useState<string | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const solved = reason !== null;
  const locked = help.viewed || api.paused;
  const decisionRight = decision !== null && decision === task.fits;
  const a = task.a;
  const b = task.b;

  const pickDrawing = (d: 'plus' | 'groups') => {
    if (locked) return;
    if (d === 'plus') {
      setDrawWrong(true);
      setMistakes((m) => m + 1);
      return;
    }
    setDrawing('groups');
    if (!decisionRight) setMistakes((m) => m + 1);
  };
  const pickReason = (id: string) => {
    if (locked || solved) return;
    if (id === task.correctReason) {
      setReason(id);
      audio.play('correct');
    } else {
      setReasonWrong((w) => [...w, id]);
      setMistakes((m) => m + 1);
    }
  };
  // טעות בדרך = עזרה (5); בלי טעויות ובלי רמז = 10; צפייה = 0
  const finalHelp = help.viewed ? 'viewed' : help.hint || mistakes > 0 ? 'hint' : 'independent';

  return (
    <section className="glass flex flex-col gap-4 p-4" data-testid="consult-task" data-kind={task.kind} data-fits={task.fits} data-reason={task.correctReason}>
      <div className="flex items-start gap-3">
        <Kifli {...kifliLook(envelope!.profile)} pose={solved ? 'happy' : 'thinking'} size={64} />
        <p className="flex-1 rounded-2xl border-2 border-[color:var(--violet)] p-3 text-xl" data-testid="claim">
          {C.scene[task.scene]!(a, b, task.claim)}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-lg font-bold">{C.decide}</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label={C.decide}>
          <Button variant={decision === true ? 'primary' : 'secondary'} aria-pressed={decision === true} disabled={locked || drawing !== null} onClick={() => setDecision(true)} data-testid="fits">
            {txt(C.fits, niqqud)}
          </Button>
          <Button variant={decision === false ? 'primary' : 'secondary'} aria-pressed={decision === false} disabled={locked || drawing !== null} onClick={() => setDecision(false)} data-testid="not-fits">
            {txt(C.notFits, niqqud)}
          </Button>
        </div>
      </div>

      {decision !== null && (
        <div className="flex flex-col gap-2">
          <p className="text-lg font-bold">{C.checkDrawing}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Button className="flex flex-col items-center gap-2" disabled={locked || drawing !== null} onClick={() => pickDrawing('plus')} data-testid="draw-plus" aria-label={C.drawPlus(a, b)}>
              <EqualGroups groups={1} perGroup={a} label="" />
              <EqualGroups groups={1} perGroup={b} label="" />
              <span>{C.drawPlus(a, b)}</span>
            </Button>
            <Button className="flex flex-col items-center gap-2" disabled={locked || drawing !== null} onClick={() => pickDrawing('groups')} data-testid="draw-groups" aria-label={C.drawGroups(a, b)}>
              <EqualGroups groups={a} perGroup={b} label="" />
              <span>{C.drawGroups(a, b)}</span>
            </Button>
          </div>
          <p className="text-lg" role="status" aria-live="polite">
            {drawing ? C.drawRight(a, b) : drawWrong ? C.drawWrong : ''}
          </p>
          {drawing && !decisionRight && (
            <div className="flex flex-col gap-2">
              <p className="text-lg font-bold">{C.changeDecision}</p>
              <Button onClick={() => setDecision(task.fits)} disabled={locked} data-testid="change-decision" className="self-start">
                {txt(task.fits ? C.fits : C.notFits, niqqud)}
              </Button>
            </div>
          )}
        </div>
      )}

      {drawing && decisionRight && (
        <div className="flex flex-col gap-2">
          <p className="text-lg font-bold">{C.why}</p>
          <div role="group" aria-label={C.why} className="flex flex-col gap-2">
            {task.reasons.map((r) => (
              <Button key={r} variant={reason === r ? 'primary' : 'secondary'} aria-pressed={reason === r} disabled={locked || (solved && reason !== r)} onClick={() => pickReason(r)} className="text-start" data-reason={r}>
                {C.reason[r](a, b)}
              </Button>
            ))}
          </div>
          <p className="text-lg" role="status" aria-live="polite">
            {solved ? txt(C.kifliThanks, niqqud) : reasonWrong.length ? C.reasonWrong : ''}
          </p>
        </div>
      )}

      <Button variant="ghost" className="self-start" onClick={() => navigate('lesson', { id: LESSON_FOR[task.kind] })}>
        {C.lesson}
      </Button>
      <TaskControls hintText={C.hint} solutionText={C.solution(a, b, task.fits)} state={help} solved={solved} onNext={() => api.completeTask(finalHelp)} niqqud={niqqud} last={api.taskIndex === config.consults.tasks - 1} />
    </section>
  );
}

function Game({ api, niqqud }: { api: GameApi; niqqud: boolean }) {
  const { envelope } = useApp();
  const pairs = envelope!.pairs;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- סבב חדש רק בהתחלה מחדש, לא בכל שמירה
  const tasks = useMemo(() => consultRound(createRng(), pairs), [api.round]);
  return <ConsultTaskView key={api.taskIndex} task={tasks[api.taskIndex]!} api={api} niqqud={niqqud} />;
}

/** קיפלי מתייעץ (סעיף 6.3): סבב של שלוש משימות, בלי שעון ובלי מיקרופון */
export function KifliConsults() {
  const { envelope } = useApp();
  const niqqud = envelope!.profile.preferences.niqqud;
  const C = strings.consults;
  return (
    <MiniGame game="kifliConsults" title={C.title} instructions={C.instructions} tasks={config.consults.tasks} supportsPair={false} demo={[{ caption: C.demo[0]! }, { caption: C.demo[1]!, visual: { k: 'groups', groups: 4, per: 6 } }, { caption: C.demo[2]! }]}>
      {(api) => <Game key={api.round} api={api} niqqud={niqqud} />}
    </MiniGame>
  );
}
