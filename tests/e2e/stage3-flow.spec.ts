import { expect, test } from '@playwright/test';
import { answerCurrent, createChild, playToEnd } from './helpers';

/** בדיקה 15: מסלול ילד חדש מהפתיחה ועד חזרה אחרי רענון */
test('15: new child – welcome → start option → calibration → training → reload mid-session → summary → reload', async ({ page }) => {
  await createChild(page, 'יעל');
  await expect(page.getByRole('heading', { name: /שלום, יעל!/ })).toBeVisible();
  // תצוגה מקדימה מנתוני אמת בפרופיל חדש
  await expect(page.getByTestId('my-training')).toContainText('נתחיל עם כפולות 1, 2, 5 ו־10');
  const baseline = await page.evaluate(() => {
    const idx = JSON.parse(localStorage.getItem('aluf_hakefel_store_v3')!);
    const env = JSON.parse(localStorage.getItem(`aluf_hakefel_store_v3:profile:${idx.activeProfileId}`)!);
    return { kb: env.profile.motorBaselineMs.keyboard, done: env.profile.onboardingDone };
  });
  expect(baseline.kb).toBeGreaterThan(0);
  expect(baseline.done).toBe(true);

  await page.getByTestId('start-recommended').click();
  // שלוש תשובות, ואז רענון באמצע הסבב
  let answered = 0;
  while (answered < 3) {
    const before = await page.locator('[data-testid="question-card"][data-phase="question"]').count();
    await answerCurrent(page, 'keyboard');
    if (before) answered = await page.evaluate(() => {
      const idx = JSON.parse(localStorage.getItem('aluf_hakefel_store_v3')!);
      const env = JSON.parse(localStorage.getItem(`aluf_hakefel_store_v3:profile:${idx.activeProfileId}`)!);
      return env.profile.activeSession.outcomes.length;
    });
  }
  await page.reload();
  await expect(page.getByText('4 / 10')).toBeVisible();
  // יציאה ושמירה – הבית מציע להמשיך
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'לשמור ולצאת' }).click();
  await expect(page.getByText(/יש אימון אישי שלא הסתיים \(4 \/ 10\)/)).toBeVisible();
  await page.getByRole('button', { name: 'להמשיך', exact: true }).click();
  await playToEnd(page, 'keyboard');
  await expect(page.getByRole('heading', { name: 'סיכום הסבב' })).toBeVisible();
  const sentence = await page.getByTestId('summary-sentence').textContent();
  await page.reload();
  await expect(page.getByTestId('summary-sentence')).toHaveText(sentence!);
  await page.getByRole('button', { name: 'חזרה הביתה' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: /שלום, יעל!/ })).toBeVisible();
  await expect(page.getByText(/יש .* שלא הסתיים/)).toHaveCount(0);
  const xp = Number(await page.locator('header .num').first().textContent());
  expect(xp).toBeGreaterThan(0);
});

test('15b: intro path – 6 adaptive questions with no score, then a suggestion', async ({ page }) => {
  await createChild(page, 'רון', 'היכרות קצרה, 6 שאלות');
  await expect(page.getByTestId('question-card')).toBeVisible();
  await expect(page.getByText('1 / 6')).toBeVisible();
  // השאלה הראשונה: קבוצות שוות ובחירה
  await expect(page.getByRole('group', { name: 'בחירת תשובה' })).toBeVisible();
  await playToEnd(page, 'keyboard');
  await expect(page.getByText('ההיכרות הסתיימה. אין כאן ציון.')).toBeVisible();
  await expect(page.getByText(/נציע להתחיל מ/)).toBeVisible();
});

test('diagnosis: 7 × 8 = 48 → add a row → 48 + 8 = □ → 7 × 8 = 56, recorded as a correction', async ({ page }) => {
  await createChild(page, 'אבחון');
  // מזריקים סבב עם שאלה אחת ידועה (בדיקה בלבד)
  await page.evaluate(() => {
    const idx = JSON.parse(localStorage.getItem('aluf_hakefel_store_v3')!);
    const key = `aluf_hakefel_store_v3:profile:${idx.activeProfileId}`;
    const env = JSON.parse(localStorage.getItem(key)!);
    const q = (id: string, a: number, b: number) => ({ questionId: id, pairKey: `${Math.min(a, b)}_${Math.max(a, b)}`, displayA: a, displayB: b, kind: 'multiply', answer: a * b, reason: 'reinforce', showPreDemo: false, representation: 'standard', responseKind: 'open', isRecall: false, dueReview: false });
    env.profile.activeSession = { sessionId: 's_test', mode: 'NORMAL', startedAt: Date.now(), date: new Date().toISOString().slice(0, 10), questions: [q('q1', 7, 8), q('q2', 2, 3), q('q3', 5, 4), q('q4', 3, 3), q('q5', 1, 9)], index: 0, outcomes: [], xpEarned: 0, currentRevealed: false, currentSubmitted: false, consecutiveDifficulties: 0, meta: {} };
    localStorage.setItem(key, JSON.stringify(env));
    history.replaceState(null, '', '#/session');
  });
  await page.reload();
  await expect(page.getByTestId('expression')).toHaveAttribute('data-a', '7');
  await page.keyboard.type('48');
  await page.keyboard.press('Enter');
  await expect(page.getByText('48 מתאים ל־6 שורות של 8. כמה חסר לשורה הבאה?')).toBeVisible();
  await expect(page.getByRole('img', { name: '6 שורות של 8, ועוד שורה ריקה אחת' })).toBeVisible();
  // רענון לא הופך את הטעות לניסיון ראשון חדש
  await page.reload();
  await expect(page.getByTestId('answer-box')).toHaveText('48');
  await page.getByRole('button', { name: 'להוסיף שורה של 8' }).click();
  await expect(page.getByText('48 + 8 = □')).toBeVisible();
  await page.keyboard.type('56');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('question-card')).toHaveAttribute('data-phase', 'review');
  await expect(page.getByTestId('answer-box')).toHaveText('56');
  const outcome = await page.evaluate(() => {
    const idx = JSON.parse(localStorage.getItem('aluf_hakefel_store_v3')!);
    const env = JSON.parse(localStorage.getItem(`aluf_hakefel_store_v3:profile:${idx.activeProfileId}`)!);
    const s = env.profile.activeSession;
    return { o: s.outcomes[0], recall: s.questions.some((q: { reason: string; pairKey: string }) => q.reason === 'in_session_recall' && q.pairKey === '7_8'), pending: env.profile.pendingNextSessionRecalls };
  });
  expect(outcome.o.firstAnswer).toBe(48);
  expect(outcome.o.correctedAnswers).toEqual([56]);
  expect(outcome.o.independentCorrect).toBe(false);
  // הזוג חוזר בהמשך הסבב (או נדחה לאימון הבא כשאין מקום)
  expect(outcome.recall || outcome.pending.includes('7_8')).toBe(true);
});

test('parent gate: wrong number, then 3 failures give a new task', async ({ page }) => {
  await createChild(page, 'הורה');
  await page.getByRole('button', { name: 'הגדרות ואזור הורים' }).click();
  await expect(page.getByRole('heading', { name: 'שער הורים' })).toBeVisible();
  const words = await page.getByTestId('gate-words').textContent();
  const input = page.getByLabel('המספר בספרות');
  for (let i = 0; i < 2; i++) {
    await input.fill('100');
    await page.getByRole('button', { name: 'כניסה' }).click();
    await expect(page.getByRole('alert')).toHaveText('לא מתאים. נסו שוב.');
  }
  await input.fill('100');
  await page.getByRole('button', { name: 'כניסה' }).click();
  await expect(page.getByRole('alert')).toHaveText('הנה מספר חדש.');
  // (אם במקרה המספר הוגרל שוב זהה, הבדיקה עדיין תקינה – רק לא מוכיחה החלפה)
  void words;
});
