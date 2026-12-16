import { ChevronDown } from 'lucide-react';
import { useApp } from '../app/appContext';
import { navigate } from '../app/router';
import { loadResult } from '../app/lastResult';
import { beginBuilt, buildFor } from '../app/sessionFlow';
import { strings, txt } from '../content/strings';
import { ltr } from '../content/he';
import { config } from '../domain/config';
import { diagnoseAnswer, errorPatterns } from '../domain/diagnosis';
import { retrievalMs } from '../domain/pedagogicalEngine';
import { compareAssessments } from '../domain/sessionService';
import { getTailoredStrategies } from '../domain/strategies';
import { Button } from '../ui/Button';
import { UnlockCelebration } from '../kifli/LazyUnlock';
import { ArrayGrid } from '../ui/MathVisuals';

const pairLabel = (a: number, b: number) => ltr(`${a} × ${b}`);

/** משוב מבדק (סעיף 4ז): עד ארבעה כרטיסים מנתוני אמת */
export function AssessmentFeedback() {
  const app = useApp();
  const { envelope, clock } = app;
  if (!envelope) return null;
  const p = envelope.profile;
  const niqqud = p.preferences.niqqud;
  const A = strings.assessmentFeedback;
  const result = loadResult(p.profileId);
  const rec = result?.finish.assessment ?? null;
  if (!result || !rec) {
    return (
      <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 outline-none">
        <h1 className="text-2xl font-extrabold">{A.title}</h1>
        <p>{strings.summary.noResult}</p>
        <Button variant="primary" onClick={() => navigate('home')}>
          {txt(strings.app.home, niqqud)}
        </Button>
      </main>
    );
  }
  const errors = rec.answers.filter((a) => !a.correct && !a.skipped);
  const skips = rec.answers.filter((a) => a.skipped).length;

  const cards: Array<{ key: string; text: string }> = [];
  // 1. שיפור – רק על שאלות משותפות עם המבדק הקודם מאותו סוג
  const prev = p.assessmentHistory.filter((a) => a.type === rec.type && a.assessmentId !== rec.assessmentId).sort((x, y) => y.at - x.at)[0];
  const cmp = compareAssessments(prev, rec);
  const improved = cmp?.improved[0];
  if (improved) {
    const ans = rec.answers.find((a) => a.pairKey === improved)!;
    cards.push({ key: 'improvement', text: A.improvement(pairLabel(ans.displayA, ans.displayB)) });
  }
  // 2. אסטרטגיה לתרגיל שהיה קשה – רק אם העוגנים מוכרים
  for (const e of errors) {
    const t = getTailoredStrategies(e.displayA, e.displayB, (k) => envelope.pairs[k]!.masteryState);
    if (t.primary) {
      cards.push({ key: 'strategy', text: A.strategy(pairLabel(e.displayA, e.displayB), ltr(t.primary.formula)) });
      break;
    }
  }
  // 3. שטף – רק כשיש מספיק מדידות תקפות
  const timed = result.finish.outcomes.filter((o) => o.timingValid && o.activeMs !== null && !o.skipped);
  if (timed.length >= config.timingSamples.min) {
    const fluent = timed.filter((o) => {
      const q = result.questions.find((x) => x.questionId === o.questionId);
      return q && o.firstAnswer === q.answer && retrievalMs(o.activeMs!, o.inputType, p.motorBaselineMs) <= config.quickRecallMs;
    }).length;
    if (fluent > 0) cards.push({ key: 'fluency', text: A.fluency(fluent) });
  }
  // 4. דפוס טעות – רק כשחזר בשתי שאלות שונות לפחות
  const diags = errors.map((e, i) => ({ questionId: `${i}`, diagnosis: diagnoseAnswer(e.displayA, e.displayB, e.answer!) }));
  const pattern = errorPatterns(diags, config.minErrorPatternQuestions)[0];
  if (pattern) {
    const ex = pattern.examples[0]!;
    cards.push({ key: 'pattern', text: `${A.pattern} ${A.patterns[pattern.kind]}. ${A.example(ex.a, ex.b, ex.answer)}` });
  }
  // משימת המשך / העמקה
  if (errors.length || skips) cards.push({ key: 'followup', text: A.followUp });
  else cards.push({ key: 'deepen', text: A.deepen });

  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 outline-none">
      <h1 className="text-3xl font-extrabold">{A.title}</h1>
      <UnlockCelebration sessionId={result.sessionId} celebrations={result.celebrations} />
      {!result.finish.completed && <p className="glass p-3 text-lg">{strings.summary.partial}</p>}
      <section className="glass flex flex-col gap-1 border-[color:var(--violet)] p-4">
        <p className="num text-3xl font-extrabold" data-testid="assessment-score">
          {A.score(rec.correct, rec.length)}
        </p>
        <p className="text-lg">{A.errorsSkips(errors.length, skips)}</p>
        {result.finish.personalBest && <p className="text-xl font-bold text-glow-amber">{strings.summary.personalBest}</p>}
        {!cmp && <p className="text-base text-ink-muted">{A.noComparison}</p>}
        <p className="text-base text-ink-muted">{A.sampleNote}</p>
      </section>
      <ul className="grid gap-3 sm:grid-cols-2">
        {cards.slice(0, 4).map((c) => (
          <li key={c.key} className="glass p-4 text-lg" data-testid="feedback-card">
            {c.text}
          </li>
        ))}
      </ul>
      <details className="group/all glass p-4">
        <summary className="touch-target flex cursor-pointer items-center text-lg font-bold">
          {A.allQuestions}
          <ChevronDown aria-hidden="true" className="ms-auto shrink-0 transition-transform group-open/all:rotate-180 motion-reduce:transition-none" />
        </summary>
        <ol className="mt-3 flex flex-col gap-3">
          {rec.answers.map((a, i) => (
            <li key={`${a.pairKey}_${i}`} className="rounded-2xl border border-line p-3">
              <p className="num math-ltr text-xl font-bold">{`${a.displayA} × ${a.displayB} = ${a.displayA * a.displayB}`}</p>
              <p>
                {A.yourAnswer}: <span className="num font-bold">{a.skipped ? A.skipped : a.answer}</span> {a.correct ? '✓' : ''}
              </p>
              {!a.correct && (
                <details className="group/one">
                  <summary className="touch-target flex cursor-pointer items-center gap-2">
                    {A.showDrawing}
                    <ChevronDown aria-hidden="true" className="shrink-0 transition-transform group-open/one:rotate-180 motion-reduce:transition-none" />
                  </summary>
                  <ArrayGrid rows={a.displayA} cols={a.displayB} size={14} label={strings.help.rowsOf(a.displayA, a.displayB)} />
                </details>
              )}
            </li>
          ))}
        </ol>
      </details>
      <nav className="grid gap-2 sm:grid-cols-3" aria-label={A.title}>
        {errors.length + skips > 0 && (
          <Button variant="primary" onClick={() => beginBuilt(app, buildFor(envelope, 'TARGETED', {}, clock))}>
            {txt(strings.summary.practiceTogether, niqqud)}
          </Button>
        )}
        <Button variant="violet" onClick={() => navigate('test-intro', { type: rec.type })}>
          {A.another}
        </Button>
        <Button variant="ghost" onClick={() => navigate('home')} autoFocus>
          {txt(strings.app.home, niqqud)}
        </Button>
      </nav>
    </main>
  );
}
