import { expect, test, type Page } from '@playwright/test';
import { createChild, setPrefs } from './helpers';

const VIEWPORTS = [
  { name: '320', width: 320, height: 568 },
  { name: '390', width: 390, height: 844 },
  { name: 'iPad portrait', width: 768, height: 1024 },
  { name: 'iPad landscape', width: 1024, height: 768 },
  { name: 'desktop', width: 1366, height: 768 },
];

async function noHorizontalScroll(page: Page, where: string) {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(r.sw, `${where}: horizontal scroll`).toBeLessThanOrEqual(r.cw);
}

/** כל כפתור גלוי נמצא בתוך רוחב המסך */
async function buttonsInside(page: Page, where: string) {
  const out = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    return [...document.querySelectorAll('button')]
      .filter((b) => b.offsetParent !== null && !b.closest('dialog:not([open])'))
      .map((b) => ({ t: b.textContent?.trim() || b.getAttribute('aria-label'), r: b.getBoundingClientRect() }))
      .filter(({ r }) => r.left < -1 || r.right > w + 1)
      .map(({ t }) => t);
  });
  expect(out, `${where}: buttons outside`).toEqual([]);
}

/** התרגיל ותיבת התשובה גלויים בתוך המסך, וספרות לא חתוכות */
async function questionVisible(page: Page, where: string) {
  const vp = page.viewportSize()!;
  for (const id of ['expression', 'answer-box']) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box, `${where}: ${id}`).not.toBeNull();
    expect(box.x, `${where}: ${id} left`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${where}: ${id} right`).toBeLessThanOrEqual(vp.width);
    expect(box.y, `${where}: ${id} top`).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, `${where}: ${id} bottom`).toBeLessThanOrEqual(vp.height);
  }
  const clipped = await page.getByTestId('expression').evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(clipped, `${where}: digits clipped`).toBe(false);
  // לוח המקשים כולו בתוך הרוחב
  const pad = (await page.getByRole('group', { name: 'לוח מקשים' }).boundingBox())!;
  expect(pad.x).toBeGreaterThanOrEqual(0);
  expect(pad.x + pad.width).toBeLessThanOrEqual(vp.width);
}

async function toQuestion(page: Page) {
  await page.getByTestId('start-recommended').click();
  const demo = page.getByRole('button', { name: 'עכשיו אני' });
  const card = page.getByTestId('question-card');
  await expect(card.or(demo)).toBeVisible();
  if (await demo.isVisible()) {
    await noHorizontalScroll(page, 'pre-demo');
    await buttonsInside(page, 'pre-demo');
    await demo.click();
  }
  await expect(card).toHaveAttribute('data-ready', 'true');
}

/** בדיקה 19 */
for (const vp of VIEWPORTS) {
  test(`19: layout at ${vp.name}`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('./');
    await noHorizontalScroll(page, 'welcome');
    await createChild(page, `רוחב${vp.width}`);
    await noHorizontalScroll(page, 'home');
    await buttonsInside(page, 'home');
    await toQuestion(page);
    await noHorizontalScroll(page, 'session');
    await buttonsInside(page, 'session');
    await questionVisible(page, 'session');
    // אחרי טעות: הסבר וציור – עדיין בלי גלילה אופקית
    const expr = page.getByTestId('expression');
    const a = Number(await expr.getAttribute('data-a'));
    const b = Number(await expr.getAttribute('data-b'));
    await page.keyboard.type(String(a * b + 1));
    await page.keyboard.press('Enter');
    await expect(page.getByText('אפשר לשנות את התשובה ולנסות שוב.')).toBeVisible();
    await noHorizontalScroll(page, 'session after error');
    await buttonsInside(page, 'session after error');
    await page.goto('./#/map');
    await noHorizontalScroll(page, 'map');
    await buttonsInside(page, 'map');
  });
}

test('19: 200% text size at 390px – no horizontal scroll, question and input visible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await createChild(page, 'טקסט');
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await noHorizontalScroll(page, 'home 200%');
  await buttonsInside(page, 'home 200%');
  await toQuestion(page);
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await noHorizontalScroll(page, 'session 200%');
  const box = (await page.getByTestId('answer-box').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});

test('19: reduced motion, muted effects and no Hebrew voice', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await createChild(page, 'שקט');
  await expect(page.locator('html')).toHaveClass(/reduce-motion/);
  await setPrefs(page, { effects: false, music: false });
  // אין קול עברי בדפדפן הבדיקה – כפתור ההקראה מוסתר
  const voices = await page.evaluate(() => speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('he')).length);
  await toQuestion(page);
  if (voices === 0) await expect(page.getByRole('button', { name: 'הקראת התרגיל' })).toHaveCount(0);
  const expr = page.getByTestId('expression');
  const a = Number(await expr.getAttribute('data-a'));
  const b = Number(await expr.getAttribute('data-b'));
  const kind = await expr.getAttribute('data-kind');
  await page.keyboard.type(String(kind === 'divide' ? b : a * b));
  await page.keyboard.press('Enter');
  await expect(page.getByText('2 / 10')).toBeVisible();
});
