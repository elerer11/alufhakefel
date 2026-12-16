import { expect, test } from '@playwright/test';
import { calibrate } from './helpers';

/** שלב 1: טעינה, CSP, בלי בקשות חיצוניות, שמירה אחרי רענון, offline. */
test('loads, creates a profile that survives reload, and makes no external requests', async ({ page, baseURL }) => {
  const external: string[] = [];
  const consoleErrors: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.origin !== new URL(baseURL!).origin && !u.protocol.startsWith('data') && !u.protocol.startsWith('blob')) external.push(r.url());
  });
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(e.message));

  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'אלוף הכפל' })).toBeVisible();
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("connect-src 'self'");

  await page.getByRole('button', { name: 'מתחילים' }).click();
  await page.getByLabel('איך לקרוא לך?').fill('  נועם  ');
  await page.getByRole('button', { name: 'דמות 🦊' }).click();
  await page.getByRole('button', { name: 'שומרים וממשיכים' }).click();
  await page.getByRole('button', { name: /^נלמד יחד/ }).click();
  await calibrate(page);
  await expect(page.getByRole('heading', { name: /שלום, נועם!/ })).toBeVisible();
  await expect(page).toHaveURL(/#\/home$/);

  await page.reload();
  await expect(page.getByRole('heading', { name: /שלום, נועם!/ })).toBeVisible();

  // הפונט העברי נטען מקומית
  const heebo = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('700 24px Heebo', 'אלוף');
  });
  expect(heebo).toBe(true);

  expect(external).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('works offline after the first load', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return !!reg.active;
  });
  // מחכים שה־SW ישלוט בדף
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'אלוף הכפל' })).toBeVisible();
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { name: 'אלוף הכפל' })).toBeVisible();
  await context.setOffline(false);
});

test('validation: empty nickname shows an accessible error', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'מתחילים' }).click();
  await page.getByRole('button', { name: 'שומרים וממשיכים' }).click();
  await expect(page.getByRole('alert')).toHaveText('צריך כינוי באורך 1 עד 20 תווים.');
});

test('two tabs: a change in one tab is visible in the other', async ({ context }) => {
  const a = await context.newPage();
  await a.goto('./');
  await a.getByRole('button', { name: 'מתחילים' }).click();
  await a.getByLabel('איך לקרוא לך?').fill('שירה');
  await a.getByRole('button', { name: 'שומרים וממשיכים' }).click();
  await a.getByRole('button', { name: /^נלמד יחד/ }).click();
  await calibrate(a);
  await expect(a.getByRole('heading', { name: /שלום, שירה!/ })).toBeVisible();
  const b = await context.newPage();
  await b.goto('./#/home');
  await expect(b.getByRole('heading', { name: /שלום, שירה!/ })).toBeVisible();
  await b.goto('./#/welcome');
  await b.getByRole('button', { name: 'החלפת שחקן' }).click();
  await b.getByRole('button', { name: 'שחקן חדש' }).click();
  await b.getByLabel('איך לקרוא לך?').fill('אורי');
  await b.getByRole('button', { name: 'שומרים וממשיכים' }).click();
  // הלשונית הראשונה קיבלה אירוע storage והתעדכנה
  await a.goto('./#/welcome');
  await a.getByRole('button', { name: 'החלפת שחקן' }).click();
  await expect(a.getByRole('button', { name: /שירה/ })).toBeVisible();
  await expect(a.getByRole('button', { name: /אורי/ })).toBeVisible();
});
