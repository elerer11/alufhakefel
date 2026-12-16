import { expect, test, type Page } from '@playwright/test';
import { numberToHebrewWords } from '../../src/domain/hebrew';
import { createChild, patchProfile } from './helpers';

/**
 * שלב 7 – סיור בכל האפליקציה בבניית הייצור:
 * בדיקה 20 – אף בקשת רשת לדומיין חיצוני ואף שגיאת console, בכל המסכים (גם אלה שנטענים בנפרד);
 * בדיקה 19 – מרכז ההפסקות, ארבעת משחקי ההפסקה, אזור ההורים ודפי ההדפסה בכל רוחב: בלי גלילה אופקית, בלי כפתור מחוץ למסך, ואזור המשחק כולו גלוי.
 */
const VIEWPORTS = [
  { name: '320', width: 320, height: 568 },
  { name: '390', width: 390, height: 844 },
  { name: 'iPad portrait', width: 768, height: 1024 },
  { name: 'iPad landscape', width: 1024, height: 768 },
  { name: 'desktop', width: 1366, height: 768 },
];

const ALL_OPEN = `const p = env.profile; p.totalXp = 700; p.kifli.evolutionPoints = 700; p.kifli.stage = 5;
  p.unlockedThemes = ['default_bootcamp','sci_fi','fantasy','sports'];
  p.celebratedMilestones = ['game_starCatcher','theme_sci_fi','game_breakout','theme_fantasy','game_snake','theme_sports','game_pong','kifli_stage_2','kifli_stage_3','kifli_stage_4','kifli_stage_5','kifli_stage_6'];
  const d = new Date(); const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  p.breakTickets = { available: 3, earnedToday: 3, date: today };`;

async function layoutOk(page: Page, where: string) {
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const outside = [...document.querySelectorAll('button')]
      .filter((b) => b.offsetParent !== null && !b.closest('dialog:not([open])'))
      .map((b) => ({ t: b.textContent?.trim() || b.getAttribute('aria-label'), r: b.getBoundingClientRect() }))
      .filter(({ r }) => r.left < -1 || r.right > w + 1)
      .map(({ t }) => t);
    return { sw: document.documentElement.scrollWidth, cw: w, outside };
  });
  expect(r.sw, `${where}: horizontal scroll`).toBeLessThanOrEqual(r.cw);
  expect(r.outside, `${where}: buttons outside`).toEqual([]);
}

async function passGate(page: Page) {
  await expect(page.getByTestId('gate-words')).toBeVisible();
  const words = (await page.getByTestId('gate-words').textContent())!.replace(/[״"]/g, '').trim();
  let n = 0;
  for (let i = 100; i <= 999; i++) if (numberToHebrewWords(i) === words) n = i;
  await page.getByLabel('המספר בספרות').fill(String(n));
  await page.getByRole('button', { name: 'כניסה' }).click();
}

for (const vp of VIEWPORTS) {
  test(`19 + 20: break games, parent area and print pages at ${vp.name} – layout, no external requests, no console errors`, async ({ page, baseURL }) => {
    test.setTimeout(120_000);
    const origin = new URL(baseURL!).origin;
    const external: string[] = [];
    const errors: string[] = [];
    page.on('request', (r) => {
      const u = r.url();
      if (!u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u);
    });
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await createChild(page, 'סיור');
    await patchProfile(page, ALL_OPEN);
    await layoutOk(page, 'home');

    await page.goto('./#/breaks');
    await expect(page.getByTestId('break-zone')).toBeVisible();
    // 4 כרטיסים ברשת 2×2 בכל רוחב
    const cards = page.locator('[data-testid^="break-card-"]');
    await expect(cards).toHaveCount(4);
    const boxes = await Promise.all((await cards.all()).map((c) => c.boundingBox()));
    expect(new Set(boxes.map((b) => Math.round(b!.y))).size, 'two rows').toBe(2);
    await layoutOk(page, 'break zone');

    for (const id of ['starCatcher', 'breakout', 'snake', 'pong']) {
      await page.goto(`./#/play?id=${id}`);
      await page.getByTestId('skip-demo').click();
      await layoutOk(page, `${id} intro`);
      await page.getByTestId('game-start').click();
      await expect(page.getByTestId('minigame')).toHaveAttribute('data-phase', 'play');
      const area = id === 'starCatcher' ? page.getByTestId('stars-calm') : page.getByTestId(`${id}-canvas`);
      const box = (await area.boundingBox())!;
      expect(box.x, `${id}: play area left`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${id}: play area right`).toBeLessThanOrEqual(vp.width + 1);
      await layoutOk(page, `${id} play`);
      await page.getByTestId('exit').click();
      await expect(page.getByTestId('break-zone')).toBeVisible();
    }

    await page.goto('./#/parent-area');
    await passGate(page);
    await expect(page.getByTestId('parent-area')).toBeVisible();
    await layoutOk(page, 'parent area');
    await page.getByTestId('chart-toggle').click();
    await layoutOk(page, 'parent area table');
    for (const kind of ['weekly', 'families', 'bingo']) {
      await page.goto(`./#/print?kind=${kind}`);
      await expect(page.getByTestId(`print-${kind}`)).toBeVisible();
      await layoutOk(page, `print ${kind}`);
    }
    // המסכים שנטענים בנפרד: המעבדה ולוח התרגול
    await page.goto('./#/lab');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('./#/practice');
    await expect(page.getByTestId('open-raceway')).toBeVisible();

    expect(external, 'external requests').toEqual([]);
    expect(errors, 'console errors').toEqual([]);
  });
}
