import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { numberToHebrewWords } from '../../src/domain/hebrew';
import { answerCurrent, createChild, playToEnd, setPrefs } from './helpers';

async function axe(page: Page, where: string) {
  // מחכים שהאנימציות והמיקוד יתייצבו
  await page.waitForTimeout(150);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${where}: ${v.id} – ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
}

async function passGate(page: Page) {
  const words = (await page.getByTestId('gate-words').textContent())!.replace(/[״"]/g, '').trim();
  let n = 0;
  for (let i = 100; i <= 999; i++) if (numberToHebrewWords(i) === words) n = i;
  expect(n).toBeGreaterThan(0);
  await page.getByLabel('המספר בספרות').fill(String(n));
  await page.getByRole('button', { name: 'כניסה' }).click();
}

/** בדיקה 18: axe בלי הפרות serious/critical – פתיחה, בית, פתרון, סיכום, מפה והורים, בכהה ובבהיר */
for (const mode of ['dark', 'light'] as const) {
  test(`18: axe – all Stage 3 screens (${mode})`, async ({ page }) => {
    await page.goto('./');
    if (mode === 'light') await page.evaluate(() => document.documentElement.classList.replace('dark', 'light'));
    await axe(page, 'welcome');
    await createChild(page, `נגיש${mode === 'dark' ? 'א' : 'ב'}`);
    if (mode === 'light') await setPrefs(page, { displayMode: 'light' });
    await expect(page.locator('html')).toHaveClass(new RegExp(mode));
    await axe(page, 'home');
    await page.getByTestId('my-training').click();
    await expect(page.getByRole('dialog', { name: 'מה מתרגלים?' })).toBeVisible();
    await axe(page, 'training menu');
    await page.getByRole('button', { name: 'אימון מומלץ' }).last().click();
    const demo = page.getByRole('button', { name: 'עכשיו אני' });
    const card = page.getByTestId('question-card');
    await expect(card.or(demo)).toBeVisible();
    if (await demo.isVisible()) {
      await axe(page, 'pre-demo');
      await demo.click();
    }
    await expect(card).toHaveAttribute('data-ready', 'true');
    await axe(page, 'session');
    // טעות → הסבר ואבחון
    const expr = page.getByTestId('expression');
    const a = Number(await expr.getAttribute('data-a'));
    const b = Number(await expr.getAttribute('data-b'));
    await page.keyboard.type(String(a * b + 1));
    await page.keyboard.press('Enter');
    await expect(page.getByText('אפשר לשנות את התשובה ולנסות שוב.')).toBeVisible();
    await axe(page, 'session – after error');
    await page.getByRole('button', { name: 'להראות את הפתרון' }).click();
    await axe(page, 'session – steps');
    await page.getByRole('button', { name: 'הבנתי, נמשיך!' }).click();
    await page.keyboard.press('Escape');
    await axe(page, 'pause dialog');
    await page.getByRole('button', { name: 'להמשיך' }).click();
    await playToEnd(page, 'keyboard');
    // הסבב הראשון חוצה 50 נקודות: חגיגת הבקיעה נפתחת פעם אחת מעל הסיכום
    await expect(page.getByTestId('unlock-celebration')).toBeVisible();
    await axe(page, 'hatch celebration');
    await page.getByRole('button', { name: 'להמשיך' }).click();
    await page.getByTestId('practiced-list').locator('summary').click();
    await expect(page.getByTestId('practiced-list').locator('li').first()).toBeVisible();
    await axe(page, 'summary');
    await page.getByRole('button', { name: 'המפה שלי' }).click();
    await axe(page, 'map');
    await page.getByRole('button', { name: /^1 כפול 1:/ }).first().click();
    await axe(page, 'map cell dialog');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'מצב חוקרים' }).click();
    await page.getByRole('button', { name: 'אלכסון הריבועים' }).click();
    await axe(page, 'map explorer');
    await page.goto('./#/home');
    await page.getByRole('button', { name: 'הגדרות ואזור הורים' }).click();
    await axe(page, 'parent gate');
    await passGate(page);
    await expect(page.getByRole('heading', { name: 'אזור הורים', level: 1 })).toBeVisible();
    await axe(page, 'parent area');
    await page.getByTestId('chart-toggle').click();
    await axe(page, 'parent area table');
    await page.getByTestId('parent-tab-print').click();
    await expect(page.getByTestId('print-weekly')).toBeVisible();
    await axe(page, 'print weekly');
    await page.getByTestId('parent-tab-settings').click();
    await expect(page.getByRole('heading', { name: 'הגדרות', level: 1 })).toBeVisible();
    await axe(page, 'settings');
    // מבדק: פתיחה, שאלה, משוב
    await page.goto('./#/test-intro?type=full');
    await axe(page, 'test intro');
    await page.getByRole('button', { name: 'מתחילים' }).click();
    await page.getByRole('button', { name: 'דילוג על הספירה' }).click();
    await expect(card).toBeVisible();
    await axe(page, 'assessment question');
    await playToEnd(page, 'keyboard');
    await expect(page.getByRole('heading', { name: 'משוב המבדק' })).toBeVisible();
    await axe(page, 'assessment feedback');
    void answerCurrent;
  });
}
