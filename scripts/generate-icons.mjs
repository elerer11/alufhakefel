// מייצר את קובצי ה־PNG של האייקון מתוך icon.svg, מקומית, בעזרת Chromium של Playwright.
// הרצה: npm run icons
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync(new URL('../public/icons/icon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, pad] of [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['icon-maskable-512.png', 512, 0.12]]) {
  await page.setViewportSize({ width: size, height: size });
  const inner = Math.round(size * (1 - pad * 2));
  await page.setContent(`<html><body style="margin:0;background:#020617;display:grid;place-items:center;width:${size}px;height:${size}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</body></html>`);
  writeFileSync(new URL(`../public/icons/${name}`, import.meta.url), await page.screenshot({ type: 'png', omitBackground: false }));
  console.log('wrote', name);
}
await browser.close();
