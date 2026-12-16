import { expect, type Page } from '@playwright/test';

/** יוצר ילד חדש מהפתיחה: כינוי → דרך התחלה → כיול הקלדה (במקלדת) */
export async function createChild(page: Page, nick: string, start: 'נלמד יחד' | 'היכרות קצרה, 6 שאלות' = 'נלמד יחד') {
  await page.goto('./');
  await page.getByRole('button', { name: 'מתחילים' }).click();
  await page.getByLabel('איך לקרוא לך?').fill(nick);
  await page.getByRole('button', { name: 'שומרים וממשיכים' }).click();
  await expect(page.getByRole('heading', { name: 'איך נתחיל?' })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^${start}`) }).click();
  await calibrate(page);
}

export async function calibrate(page: Page) {
  await expect(page.getByRole('heading', { name: 'בדיקת מהירות הקלדה' })).toBeVisible();
  for (let i = 0; i < 3; i++) {
    const target = page.getByTestId('calibration-target');
    const t = (await target.textContent())!.trim();
    await page.keyboard.type(t);
    await page.keyboard.press('Enter');
    if (i < 2) await expect(target).not.toHaveText(t);
  }
}

export function answerFor(a: number, b: number, kind: string): number {
  if (kind === 'divide') return b;
  if (kind === 'missing_a') return a;
  if (kind === 'missing_b') return b;
  return a * b;
}

/** עונה נכון על השאלה הנוכחית. mode: מקלדת בלבד או מגע בלבד. מחזיר false אם הסבב הסתיים. */
export async function answerCurrent(page: Page, mode: 'keyboard' | 'touch'): Promise<boolean> {
  const end = page.getByRole('heading', { name: /סיכום הסבב|משוב המבדק/ });
  const card = page.getByTestId('question-card');
  const demo = page.getByRole('button', { name: 'עכשיו אני' });
  const next = page.getByRole('button', { name: /^(לשאלה הבאה|הבנתי, נמשיך!)$/ });
  await expect(end.or(card).or(demo)).toBeVisible();
  if (await end.isVisible()) return false;
  if (await demo.isVisible()) {
    if (mode === 'keyboard') await page.keyboard.press('Enter');
    else await demo.tap();
    return true;
  }
  const phase = await card.getAttribute('data-phase');
  if (phase === 'review') {
    if (mode === 'keyboard') {
      await expect(next).toBeFocused();
      await page.keyboard.press('Enter');
    } else await next.tap();
    return true;
  }
  if (phase !== 'question') {
    await page.waitForTimeout(100);
    return true;
  }
  await expect(card).toHaveAttribute('data-ready', 'true');
  const qid = await card.getAttribute('data-qid');
  const expr = page.getByTestId('expression');
  const a = Number(await expr.getAttribute('data-a'));
  const b = Number(await expr.getAttribute('data-b'));
  const kind = (await expr.getAttribute('data-kind'))!;
  const ans = String(answerFor(a, b, kind));
  const choice = page.getByRole('group', { name: 'בחירת תשובה' });
  if (await choice.isVisible()) {
    const btn = choice.getByRole('button', { name: ans, exact: true });
    if (mode === 'keyboard') {
      await btn.focus();
      await page.keyboard.press('Enter');
    } else await btn.tap();
  } else if (mode === 'keyboard') {
    await page.keyboard.type(ans);
    await page.keyboard.press('Enter');
  } else {
    const pad = page.getByRole('group', { name: 'לוח מקשים' });
    for (const d of ans) await pad.getByRole('button', { name: d, exact: true }).tap();
    await pad.getByRole('button', { name: 'אישור' }).tap();
  }
  await expect(end.or(card.and(page.locator(`:not([data-qid="${qid}"])`))).or(page.locator('[data-phase="review"]')).or(demo)).toBeVisible();
  return true;
}

export async function playToEnd(page: Page, mode: 'keyboard' | 'touch', max = 60) {
  for (let i = 0; i < max; i++) if (!(await answerCurrent(page, mode))) return;
  throw new Error('session did not end');
}

/** מצב תצוגה דרך האחסון (לבדיקות בלבד) */
export async function setPrefs(page: Page, prefs: Record<string, unknown>) {
  await page.evaluate((p) => {
    const idx = JSON.parse(localStorage.getItem('aluf_hakefel_store_v3')!);
    const key = `aluf_hakefel_store_v3:profile:${idx.activeProfileId}`;
    const env = JSON.parse(localStorage.getItem(key)!);
    Object.assign(env.profile.preferences, p);
    localStorage.setItem(key, JSON.stringify(env));
  }, prefs);
  await page.reload();
}

/** שינוי ישיר של רשומת הפרופיל הפעיל (הכנת מצב לבדיקה), ואז רענון */
export async function patchProfile(page: Page, fn: string) {
  await page.evaluate((code) => {
    const idx = JSON.parse(localStorage.getItem('aluf_hakefel_store_v3')!);
    const key = `aluf_hakefel_store_v3:profile:${idx.activeProfileId}`;
    const env = JSON.parse(localStorage.getItem(key)!);
    new Function('env', code)(env);
    localStorage.setItem(key, JSON.stringify(env));
  }, fn);
  await page.reload();
}
