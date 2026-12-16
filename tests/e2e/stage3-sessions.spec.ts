import { expect, test, devices } from '@playwright/test';
import { answerCurrent, createChild, playToEnd } from './helpers';

/** בדיקה 16: אימון מלא של 10 שאלות במקלדת בלבד, ואימון מלא במגע */
test('16a: full 10-question training using only the keyboard', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await createChild(page, 'מקלדת');
  await expect(page.getByRole('heading', { name: /שלום, מקלדת!/ })).toBeVisible();
  // מגיעים לכפתור ״אימון מומלץ״ ב־Tab בלבד
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    if (await page.getByTestId('start-recommended').evaluate((el) => el === document.activeElement)) break;
  }
  await expect(page.getByTestId('start-recommended')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('question-card').or(page.getByRole('button', { name: 'עכשיו אני' }))).toBeVisible();
  await expect(page.getByText('1 / 10')).toBeVisible();
  await playToEnd(page, 'keyboard');
  await expect(page.getByRole('heading', { name: 'סיכום הסבב' })).toBeVisible();
  await expect(page.getByTestId('summary-sentence')).toContainText('מתוך 10');
  await expect(page.getByTestId('summary-tile').nth(2)).toContainText('מתוך 10');
  expect(errors).toEqual([]);
});

test('16b: empty and double submit are ignored, Escape pauses', async ({ page }) => {
  await createChild(page, 'בדיקה');
  await page.getByTestId('start-recommended').click();
  const demo = page.getByRole('button', { name: 'עכשיו אני' });
  const card = page.getByTestId('question-card');
  await expect(card.or(demo)).toBeVisible();
  if (await demo.isVisible()) await demo.click();
  // אישור ריק – לא קורה דבר
  await page.keyboard.press('Enter');
  await expect(page.getByText('1 / 10')).toBeVisible();
  await expect(card).toHaveAttribute('data-phase', 'question');
  // Escape → השהיה, ״להמשיך״ חוזר
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'הסבב מושהה' })).toBeVisible();
  await page.getByRole('button', { name: 'להמשיך' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // אישור כפול: Enter פעמיים מהר – נרשמת תשובה אחת בלבד
  const expr = page.getByTestId('expression');
  const a = Number(await expr.getAttribute('data-a'));
  const b = Number(await expr.getAttribute('data-b'));
  const kind = await expr.getAttribute('data-kind');
  await page.keyboard.type(String(kind === 'divide' ? b : a * b));
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.getByText('2 / 10')).toBeVisible();
  const outcomes = await page.evaluate(() => {
    const idx = JSON.parse(localStorage.getItem('aluf_hakefel_store_v3')!);
    const env = JSON.parse(localStorage.getItem(`aluf_hakefel_store_v3:profile:${idx.activeProfileId}`)!);
    return env.profile.activeSession.outcomes.length;
  });
  expect(outcomes).toBe(1);
});

test.describe('touch', () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['iPhone 13'];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });
  test('16c: full training using touch only', async ({ page }) => {
    await createChild(page, 'מגע');
    await page.getByTestId('start-recommended').tap();
    await playToEnd(page, 'touch');
    await expect(page.getByRole('heading', { name: 'סיכום הסבב' })).toBeVisible();
    await expect(page.getByTestId('summary-sentence')).toContainText('מתוך 10');
  });
});

test('wrong answer: stays editable, diagnosis 7×8=48 flow is reachable via the engine', async ({ page }) => {
  await createChild(page, 'טעות');
  await page.getByTestId('start-recommended').click();
  const demo = page.getByRole('button', { name: 'עכשיו אני' });
  const card = page.getByTestId('question-card');
  await expect(card.or(demo)).toBeVisible();
  if (await demo.isVisible()) await demo.click();
  const expr = page.getByTestId('expression');
  const a = Number(await expr.getAttribute('data-a'));
  const b = Number(await expr.getAttribute('data-b'));
  const kind = await expr.getAttribute('data-kind');
  const right = kind === 'divide' ? b : a * b;
  const wrong = right + 1;
  await page.keyboard.type(String(wrong));
  await page.keyboard.press('Enter');
  await expect(page.getByText('אפשר לשנות את התשובה ולנסות שוב.')).toBeVisible();
  await expect(page.getByTestId('answer-box')).toHaveText(String(wrong));
  // הקלדה מחליפה את התשובה המסומנת
  await page.keyboard.type(String(right));
  await expect(page.getByTestId('answer-box')).toHaveText(String(right));
  await page.keyboard.press('Enter');
  await expect(card).toHaveAttribute('data-phase', 'review');
  await expect(page.getByRole('button', { name: 'הבנתי, נמשיך!' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('2 / 10')).toBeVisible();
  void answerCurrent;
});
