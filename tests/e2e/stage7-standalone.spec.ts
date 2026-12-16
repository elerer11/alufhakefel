import { copyFileSync, existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { calibrate } from './helpers';

/**
 * שלב 7 – גרסת הקובץ היחיד (סעיף 14.3): standalone/index.html מועתק לתיקייה ריקה ומוגש בשרת סטטי מקומי,
 * ונבדק גם בפתיחה ישירה (file://). צריך להריץ קודם: npm run build:standalone
 */
const FILE = resolve(import.meta.dirname, '../../standalone/index.html');
let server: Server;
let dir: string;
let base: string;

test.beforeAll(async () => {
  if (!existsSync(FILE)) throw new Error('standalone/index.html missing – run npm run build:standalone');
  dir = mkdtempSync(join(tmpdir(), 'aluf-standalone-'));
  copyFileSync(FILE, join(dir, 'index.html'));
  server = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    if (path === '/' || path === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(readFileSync(join(dir, 'index.html')));
    } else {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const addr = server.address();
  base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}/`;
});
test.afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

function watch(page: Page, origin: string) {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith('data:') && !u.startsWith('blob:') && !u.startsWith(origin)) requests.push(u);
  });
  return { errors, requests };
}

async function walkThrough(page: Page, url: string) {
  await page.goto(url);
  await page.getByRole('button', { name: 'מתחילים' }).click();
  await page.getByLabel('איך לקרוא לך?').fill('קובץ');
  await page.getByRole('button', { name: 'שומרים וממשיכים' }).click();
  await page.getByRole('button', { name: /^נלמד יחד/ }).click();
  await calibrate(page);
  await expect(page.getByTestId('start-recommended')).toBeVisible();
  // המסכים שבבנייה הרגילה נטענים בנפרד – כאן הם חלק מהקובץ
  await page.goto(`${url}#/lab`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto(`${url}#/practice`);
  await expect(page.getByTestId('open-raceway')).toBeVisible();
  await page.goto(`${url}#/breaks`);
  await expect(page.getByTestId('break-zone')).toBeVisible();
  await page.goto(`${url}#/parent?next=parent-area`);
  await expect(page.getByTestId('gate-words')).toBeVisible();
}

test('14.3: the single file works from an empty folder on a local static server – no other file is requested, no SW, progress kept', async ({ page }) => {
  const w = watch(page, base);
  const fetched: string[] = [];
  page.on('request', (r) => fetched.push(new URL(r.url()).pathname));
  await walkThrough(page, base);
  await page.goto(`${base}#/home`);
  await page.reload();
  await expect(page.getByText('שלום, קובץ!')).toBeVisible();
  expect(new Set(fetched.filter((p) => p !== '/' && !p.startsWith('/index.html')))).toEqual(new Set());
  expect(await page.evaluate(async () => (await navigator.serviceWorker?.getRegistrations())?.length ?? 0)).toBe(0);
  expect(w.requests).toEqual([]);
  expect(w.errors).toEqual([]);
});

test('14.3: the single file also opens directly (file://) – the app runs; whether saving survives is browser-dependent', async ({ page }) => {
  const url = `file://${join(dir, 'index.html')}`;
  const w = watch(page, 'file://');
  await walkThrough(page, url);
  await page.goto(`${url}#/home`);
  await page.reload();
  // בכרומיום השמירה נשארת בין טעינות של אותו קובץ; בדפדפנים אחרים (למשל ספארי) זה לא מובטח – ולכן ההמלצה היא כתובת אתר קבועה
  await expect(page.getByText('שלום, קובץ!')).toBeVisible();
  expect(w.requests).toEqual([]);
  expect(w.errors).toEqual([]);
});
