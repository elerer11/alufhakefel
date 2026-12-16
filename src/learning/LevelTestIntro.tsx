import { useState } from 'react';
import { useApp } from '../app/appContext';
import { navigate, type Route } from '../app/router';
import { beginBuilt, buildFor } from '../app/sessionFlow';
import { strings, txt } from '../content/strings';
import { Button } from '../ui/Button';

/** פתיחת מבדק: השיא מאותו סוג, מספר השאלות האמיתי ושלוש הנחיות */
export function LevelTestIntro({ route }: { route: Route }) {
  const app = useApp();
  const { envelope, clock } = app;
  const type = route.params.type === 'partial' ? 'partial' : 'full';
  const multipliers = (route.params.m ?? '')
    .split(',')
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 10);
  // הסבב נבנה פעם אחת, כך שמספר השאלות המוצג הוא האמיתי
  const [built] = useState(() => (envelope ? buildFor(envelope, type === 'full' ? 'ASSESSMENT_FULL' : 'ASSESSMENT_PARTIAL', { multipliers }, clock) : null));
  if (!envelope || !built) return null;
  const niqqud = envelope.profile.preferences.niqqud;
  const T = strings.testIntro;
  const n = built.questions.length;
  const best = envelope.profile.assessmentBests[`${type}:${n}`];
  const title = strings.modes[type === 'full' ? 'ASSESSMENT_FULL' : 'ASSESSMENT_PARTIAL'];
  return (
    <main id="main" tabIndex={-1} className="safe-area relative z-10 mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 outline-none">
      <section className="glass flex flex-col gap-4 border-[color:var(--violet)] p-5">
        <h1 className="text-3xl font-extrabold">{title}</h1>
        {built.issue ? (
          <p role="alert" className="text-lg">
            {strings.home.emptyPool}
          </p>
        ) : (
          <>
            <p className="num text-xl font-bold">{T.count(n)}</p>
            <p className="text-lg">{best === undefined ? T.noBest : T.best(best, n)}</p>
            <ol className="flex list-decimal flex-col gap-2 ps-6 text-xl">
              <li>{txt(T.rule1, niqqud)}</li>
              <li>{txt(T.rule2, niqqud)}</li>
              <li>{txt(T.rule3, niqqud)}</li>
            </ol>
            <Button variant="violet" autoFocus onClick={() => beginBuilt(app, built)}>
              {strings.home.startSession}
            </Button>
          </>
        )}
        <Button variant="ghost" onClick={() => navigate('home')}>
          {txt(strings.app.back, niqqud)}
        </Button>
      </section>
    </main>
  );
}
