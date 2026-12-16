import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { numberToHebrewWords } from '../../src/domain/hebrew';
import { createChild, patchProfile, playToEnd, setPrefs } from './helpers';

/**
 * שלב 7 – אזור ההורים המלא ודפי ההדפסה (סעיף 4י), ובדיקה 18 למסכי ההורים.
 * הנתונים מגיעים מאימון אמיתי; רק דפוס הטעות נוסף ישירות לאחסון (שתי תצפיות), כדי לבדוק את סף ״2 שאלות שונות״.
 */

async function axe(page: Page, where: string) {
  await page.waitForTimeout(150);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${where}: ${v.id} – ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
}

async function passGate(page: Page) {
  await expect(page.getByRole('heading', { name: 'שער הורים' })).toBeVisible();
  const words = (await page.getByTestId('gate-words').textContent())!.replace(/[״"]/g, '').trim();
  let n = 0;
  for (let i = 100; i <= 999; i++) if (numberToHebrewWords(i) === words) n = i;
  await page.getByLabel('המספר בספרות').fill(String(n));
  await page.getByRole('button', { name: 'כניסה' }).click();
}

const ADD_ERRORS = `
  const mk = (a, b, ans, i) => ({ questionId: 'seed_' + i, sessionId: 'seed', mode: 'NORMAL', date: env.profile.dailyHistory.at(-1).date, at: Date.now() + i,
    displayA: a, displayB: b, firstCorrect: false, firstAnswer: ans, help: 'none', helpBeforeAttempt: false, skipped: false, inputType: 'keyboard',
    responseKind: 'open', direct: true, dueReview: false, independentOpportunity: true, independentSuccess: false, activeMs: 4000, timingValid: true });
  env.pairs['6_7'].observations.push(mk(6, 7, 13, 1)); env.pairs['6_7'].masteryState = 'learning';
  env.pairs['4_8'].observations.push(mk(4, 8, 12, 2)); env.pairs['4_8'].masteryState = 'learning';`;

test('4י: the parent area needs the gate, shows real data with explanations, "no data" days, and table/chart views', async ({ page }) => {
  test.setTimeout(120_000);
  await createChild(page, 'נתונים');
  // לפני אימון: ״אין נתונים״ ולא אפס
  await page.goto('./#/parent-area');
  await passGate(page);
  await expect(page.getByTestId('parent-area')).toBeVisible();
  await expect(page.getByTestId('stat-first-try')).toContainText('אין נתונים');
  await expect(page.getByTestId('stat-coverage')).toContainText('0 מתוך 55');
  await expect(page.locator('[data-day="empty"]')).toHaveCount(30);

  // אימון אמיתי
  await page.goto('./#/home');
  await page.getByTestId('start-recommended').click();
  await playToEnd(page, 'keyboard');
  await patchProfile(page, ADD_ERRORS);

  // שער שעבר לפני רגע עדיין תקף בלשונית – אבל אחרי רענון (הזיכרון התאפס) חוזרים לשער
  await page.goto('./#/parent-area');
  await passGate(page);
  const area = page.getByTestId('parent-area');
  await expect(area).toBeVisible();
  await expect(page.getByRole('heading', { name: 'אזור הורים', level: 1 })).toBeVisible();
  await expect(page.getByTestId('stat-coverage')).not.toContainText('0 מתוך 55');
  await expect(page.getByTestId('stat-coverage')).toContainText('תורגלו לפחות פעם אחת');
  await expect(page.getByTestId('stat-first-try')).toContainText(/\d+ מתוך \d+ ניסיונות \(\d+%\)/);
  await expect(page.getByTestId('stat-help')).toBeVisible();
  await expect(page.getByTestId('stat-reviews')).toContainText('מחכות');
  await expect(page.getByTestId('stat-division')).toContainText(/מצליחים לבד|כבוי/);
  await expect(page.getByTestId('stat-accuracy')).toContainText('אימון רגיל וקצר');
  await expect(page.getByTestId('stat-trend')).toContainText('עוד לא נעשה מבדק');
  // זמני תגובה: מקלדת – יש מספיק מדידות; לוח מספרים – לא
  await expect(page.getByTestId('median-keyboard')).toContainText('חציון');
  await expect(page.getByTestId('median-numpad')).toContainText('אין עדיין מספיק מדידות');
  await expect(page.getByTestId('stat-timing')).toContainText('עד 3 שניות');
  await expect(page.getByTestId('stat-errors')).toContainText('חיבור במקום כפל');
  await expect(page.getByTestId('stat-errors')).toContainText('נענה 13');
  await expect(page.getByTestId('stat-strengthen')).toContainText('6 × 7');
  await expect(page.getByTestId('stat-home')).toContainText(/סדרו|ספרו יחד/);
  // גרף: היום פעיל, שאר הימים ״אין נתונים״; טבלה חלופית
  await expect(page.locator('[data-day="active"]')).toHaveCount(1);
  await expect(page.locator('[data-day="empty"]')).toHaveCount(29);
  await page.getByTestId('daily-chart').hover();
  await expect(page.getByTestId('chart-tooltip')).not.toBeEmpty();
  await axe(page, 'parent area (dark)');
  await page.getByTestId('chart-toggle').click();
  const table = page.getByTestId('daily-table');
  await expect(table.locator('tbody tr')).toHaveCount(30);
  await expect(table.locator('tbody tr[data-empty="yes"]')).toHaveCount(29);
  await expect(table.locator('tbody tr').first()).toContainText(/\d/);
  await expect(table.locator('tbody tr').nth(1)).toContainText('אין נתונים');
  // מעבר להגדרות וחזרה
  await page.getByTestId('parent-tab-settings').click();
  await expect(page.getByRole('heading', { name: 'הגדרות', level: 1 })).toBeVisible();
  await page.getByTestId('settings-parent-area').click();
  await expect(area).toBeVisible();

  await setPrefs(page, { displayMode: 'light' });
  await page.goto('./#/parent-area');
  await passGate(page);
  await expect(area).toBeVisible();
  await axe(page, 'parent area (light)');
});

test('4י: print pages – weekly summary fits one A4 page, family cards for chosen tables, two-player bingo', async ({ page }) => {
  test.setTimeout(120_000);
  await createChild(page, 'הדפסה');
  await page.getByTestId('start-recommended').click();
  await playToEnd(page, 'keyboard');
  await page.goto('./#/print');
  await passGate(page);
  const weekly = page.getByTestId('print-weekly');
  await expect(weekly).toContainText('סיכום שבועי – הדפסה');
  await expect(weekly).toContainText('התאמנו ב־יום אחד השבוע');
  await expect(weekly).toContainText('פעילות לבית');
  await axe(page, 'print weekly');
  // הדפסה אמיתית ל־PDF: עמוד אחד, ובלי כפתורי המסך
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByTestId('print-now')).toBeHidden();
  await expect(weekly).toBeVisible();
  const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  expect(pages).toBe(1);
  await page.emulateMedia({ media: 'screen' });

  // קלפי משפחות: כפולת 7 בלבד – 10 קלפים, כל אחד עם 4 תרגילים (7 × 7 – שניים, בלי כפילות)
  await page.getByTestId('print-kind-families').click();
  const pressed = page.locator('[data-testid="print-pages"] fieldset button[aria-pressed="true"]');
  while ((await pressed.count()) > 0) await pressed.first().click();
  await expect(page.getByTestId('print-families')).toContainText('בוחרים לפחות כפולה אחת');
  await expect(page.getByTestId('print-now')).toBeDisabled();
  await page.locator('[data-testid="print-pages"] fieldset button', { hasText: /^7$/ }).click();
  const cards = page.getByTestId('family-card');
  await expect(cards).toHaveCount(10);
  await expect(cards.filter({ hasText: '3 × 7 = 21' })).toContainText('21 ÷ 7 = 3');
  await expect(cards.filter({ hasText: '7 × 7 = 49' }).locator('span')).toHaveCount(2);
  await axe(page, 'print families');

  // בינגו: שני לוחות 4×4 עם מכפלות שונות, רשימת קריאה, ולוחות חדשים בלחיצה
  await page.getByTestId('print-kind-bingo').click();
  const boards = page.getByTestId('bingo-board');
  await expect(boards).toHaveCount(2);
  for (const b of await boards.all()) {
    const cells = (await b.locator('td').allTextContents()).map((t) => t.trim());
    expect(cells).toHaveLength(16);
    expect(new Set(cells).size).toBe(16);
  }
  const before = await boards.first().locator('td').allTextContents();
  const calls = await page.getByTestId('bingo-calls').locator('li').allTextContents();
  const products = new Set((await boards.locator('td').allTextContents()).map((t) => Number(t.trim())));
  expect(new Set(calls.map((c) => c.split('×').map(Number).reduce((x, y) => x * y)))).toEqual(products);
  await page.getByTestId('bingo-new').click();
  await expect.poll(async () => (await boards.first().locator('td').allTextContents()).join(',')).not.toBe(before.join(','));
  await axe(page, 'print bingo');
  await page.emulateMedia({ media: 'print' });
  const pdf2 = await page.pdf({ format: 'A4', preferCSSPageSize: true });
  expect((pdf2.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBeLessThanOrEqual(2);
});

test('10.2: parent-only notices – one-time "add to home screen" banner and the 14-day backup reminder', async ({ page }) => {
  await createChild(page, 'הודעות');
  await patchProfile(page, `env.profile.storage.persisted = false; env.profile.practiceDates = ['2026-01-01'];`);
  // הילד לא רואה את ההודעות במסך הבית
  await expect(page.getByTestId('start-recommended')).toBeVisible();
  await expect(page.getByTestId('install-banner')).toHaveCount(0);
  await page.goto('./#/parent-area');
  await passGate(page);
  const banner = page.getByTestId('install-banner');
  await expect(banner).toContainText('הוסיפו את אלוף הכפל למסך הבית');
  await expect(banner).toContainText('באייפון');
  await expect(banner).toContainText('באנדרואיד');
  await expect(page.getByTestId('backup-reminder')).toContainText('עוד לא נעשה גיבוי');
  await axe(page, 'parent notices');
  await page.getByTestId('install-ok').click();
  await page.getByTestId('backup-later').click();
  await expect(banner).toHaveCount(0);
  await expect(page.getByTestId('backup-reminder')).toHaveCount(0);
  const st = await page.evaluate(() => {
    const idx = JSON.parse(localStorage.getItem('aluf_hakefel_store_v3')!);
    return JSON.parse(localStorage.getItem(`aluf_hakefel_store_v3:profile:${idx.activeProfileId}`)!).profile.storage;
  });
  expect(st.installBannerShown).toBe(true);
  expect(st.lastBackupReminder).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  // אחרי רענון (ושער מחדש) – לא חוזרות
  await page.reload();
  await passGate(page);
  await expect(page.getByTestId('parent-area')).toBeVisible();
  await expect(page.getByTestId('install-banner')).toHaveCount(0);
  await expect(page.getByTestId('backup-reminder')).toHaveCount(0);
});
