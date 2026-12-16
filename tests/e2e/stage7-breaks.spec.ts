import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createChild, patchProfile } from './helpers';

/**
 * שלב 7 – בדיקה 17 לארבעת משחקי ההפסקה ולמרכז ההפסקות (סעיפים 8.5 ו־9.5):
 * פתיחה, הוראות, קלט, משחק בפועל, השהיה, סיום, ניקוד, שיא לפי מצב וקושי, כרטיס שנשרף רק בסבב שהסתיים,
 * בלי נקודות התקדמות, ״שוב״ רק כשנשאר כרטיס, יציאה בלי שאריות, ונעילה לפי נקודות או כרטיס.
 */

const TRACK = `(() => {
  const r = { intervals: new Set(), timeouts: new Set(), raf: 0, audio: 0 };
  window.__res = r;
  const si = window.setInterval.bind(window), ci = window.clearInterval.bind(window);
  const st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window);
  window.setInterval = (fn, ms, ...a) => { const id = si(fn, ms, ...a); r.intervals.add(id); return id; };
  window.clearInterval = (id) => { r.intervals.delete(id); return ci(id); };
  window.setTimeout = (fn, ms, ...a) => { let id; id = st((...b) => { r.timeouts.delete(id); typeof fn === 'function' && fn(...b); }, ms, ...a); r.timeouts.add(id); return id; };
  window.clearTimeout = (id) => { r.timeouts.delete(id); return ct(id); };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => { r.raf++; return raf(cb); };
  const start = AudioScheduledSourceNode.prototype.start;
  AudioScheduledSourceNode.prototype.start = function (...a) { r.audio++; this.addEventListener('ended', () => r.audio--); return start.apply(this, a); };
})();`;

async function press(page: Page, loc: Locator) {
  await expect(loc).toBeEnabled();
  await loc.focus();
  await page.keyboard.press('Enter');
}

async function axe(page: Page, where: string) {
  await page.waitForTimeout(150);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${where}: ${v.id} – ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
}

async function profile(page: Page) {
  return page.evaluate(() => {
    const idx = JSON.parse(localStorage.getItem('aluf_hakefel_store_v3')!);
    return JSON.parse(localStorage.getItem(`aluf_hakefel_store_v3:profile:${idx.activeProfileId}`)!);
  });
}

async function today(page: Page) {
  return page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
}

/** ילד עם 700 נקודות (כל המשחקים פתוחים) ו־n כרטיסים להיום */
async function readyChild(page: Page, nick: string, tickets = 3) {
  await createChild(page, nick);
  const d = await today(page);
  await patchProfile(page, `env.profile.totalXp = 700; env.profile.kifli.evolutionPoints = 700; env.profile.kifli.stage = 5; env.profile.celebratedMilestones = ['game_starCatcher','theme_sci_fi','game_breakout','theme_fantasy','game_snake','theme_sports','game_pong','kifli_stage_2','kifli_stage_3','kifli_stage_4','kifli_stage_5','kifli_stage_6']; env.profile.unlockedThemes = ['default_bootcamp', 'sci_fi', 'fantasy', 'sports']; env.profile.breakTickets = { available: ${tickets}, earnedToday: ${tickets}, date: '${d}' };`);
}

async function openFromZone(page: Page, id: string) {
  await page.goto('./#/home');
  await press(page, page.getByTestId('open-breaks'));
  await expect(page.getByTestId('break-zone')).toBeVisible();
  await press(page, page.getByTestId(`open-${id}`));
  const game = page.getByTestId('minigame');
  await expect(game).toHaveAttribute('data-game', id);
  await expect(game).toHaveAttribute('data-phase', 'intro');
  await expect(page.getByTestId('game-intro')).toContainText('ההוראה');
  await press(page, page.getByTestId('skip-demo'));
  await axe(page, `${id} intro`);
  return game;
}

async function pauseAndResume(page: Page) {
  await press(page, page.getByTestId('pause'));
  await expect(page.getByRole('dialog', { name: 'המשחק מושהה' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** סיום: כרטיס נשרף, אין נקודות התקדמות, והשיא נשמר במפתח של המצב */
async function expectBreakEnd(page: Page, bestKey: string, xp0: number, ticketsLeft: number) {
  await expect(page.getByTestId('minigame')).toHaveAttribute('data-phase', 'end');
  await expect(page.getByTestId('final-score')).toBeVisible();
  await expect(page.getByTestId('best')).toBeVisible();
  await expect(page.getByTestId('ticket-line')).toContainText(`נשארו היום: ${ticketsLeft}`);
  await expect(page.getByTestId('xp-line')).toHaveCount(0);
  const p = await profile(page);
  expect(p.profile.totalXp).toBe(xp0);
  expect(p.profile.kifli.evolutionPoints).toBe(xp0);
  expect(p.profile.breakTickets.available).toBe(ticketsLeft);
  expect(p.profile.gameHighScores[bestKey]).toBeDefined();
  return p;
}

async function expectNoLeftovers(page: Page, base: number[]) {
  await page.waitForTimeout(2500);
  const res = await page.evaluate(async () => {
    const r = (window as unknown as { __res: { intervals: Set<number>; timeouts: Set<number>; raf: number; audio: number } }).__res;
    const raf0 = r.raf;
    await new Promise((ok) => window.setTimeout(ok, 600));
    return { intervals: [...r.intervals], timeouts: r.timeouts.size, rafDelta: r.raf - raf0, audio: r.audio, speaking: window.speechSynthesis.speaking || window.speechSynthesis.pending };
  });
  expect(res.intervals.filter((i) => !base.includes(i))).toEqual([]);
  expect(res.timeouts).toBe(0);
  expect(res.rafDelta).toBe(0);
  expect(res.audio).toBe(0);
  expect(res.speaking).toBe(false);
}

test('8.5: break games stay locked by points (with how much is missing) and by tickets; learning games never lock', async ({ page }) => {
  await createChild(page, 'נעילה');
  await page.goto('./#/breaks');
  await expect(page.getByTestId('break-zone')).toBeVisible();
  await expect(page.getByTestId('break-card-starCatcher')).toHaveAttribute('data-locked', 'xp');
  await expect(page.getByTestId('break-card-starCatcher')).toContainText('חסרות עוד 50 נקודות');
  await expect(page.getByTestId('break-card-pong')).toContainText('חסרות עוד 600 נקודות');
  await expect(page.getByTestId('open-pong')).toHaveCount(0);
  await axe(page, 'break zone locked');
  // כניסה ישירה – ההתחלה חסומה, עם הסבר
  await page.goto('./#/play?id=pong');
  await expect(page.getByTestId('game-start')).toBeDisabled();
  await expect(page.getByTestId('start-blocked')).toContainText('חסרות עוד 600');
  // הפסקה בתנועה ולוח התרגול תמיד פתוחים
  await page.goto('./#/breaks');
  await press(page, page.getByTestId('zone-movement'));
  await expect(page.getByTestId('game-start')).toBeEnabled();
  await page.goto('./#/practice');
  await expect(page.getByTestId('open-raceway')).toBeEnabled();

  // מספיק נקודות אבל אין כרטיס: נעול עם סמל אחר, וכפתור ישיר לאימון קצר
  await patchProfile(page, `env.profile.totalXp = 700; env.profile.celebratedMilestones = ['game_starCatcher','theme_sci_fi','game_breakout','theme_fantasy','game_snake','theme_sports','game_pong'];`);
  await page.goto('./#/breaks');
  await expect(page.getByTestId('break-card-snake')).toHaveAttribute('data-locked', 'no_ticket');
  await expect(page.getByTestId('break-card-snake')).toContainText('אין כרטיס הפסקה');
  await press(page, page.getByTestId('zone-short-training'));
  await expect(page).toHaveURL(/#\/(session|home|calibrate)/);
});

test('17: Star Catcher (calm) – collect or pass 15 items, pause, finish, best, ticket used, no XP, again, exit clean', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(TRACK);
  await readyChild(page, 'כוכבים');
  const xp0 = (await profile(page)).profile.totalXp;
  const game = await openFromZone(page, 'starCatcher');
  await expect(page.getByTestId('mode-calm')).toBeChecked();
  const base: number[] = await page.evaluate(() => [...(window as unknown as { __res: { intervals: Set<number> } }).__res.intervals]);
  await press(page, page.getByTestId('game-start'));
  await expect(game).toHaveAttribute('data-phase', 'play');
  const calm = page.getByTestId('stars-calm');
  let stars = 0;
  for (let i = 0; i < 15; i++) {
    await expect(calm).toHaveAttribute('data-index', String(i));
    const kind = await calm.getAttribute('data-kind');
    if (kind === 'star') stars++;
    if (i === 0) {
      await axe(page, 'stars calm play');
      await pauseAndResume(page);
    }
    await press(page, page.getByTestId(kind === 'star' ? 'stars-collect' : 'stars-pass'));
  }
  const p = await expectBreakEnd(page, 'starCatcher:calm', xp0, 2);
  expect(p.profile.gameHighScores['starCatcher:calm']).toBe(stars * 10);
  await expect(page.getByTestId('final-score')).toContainText(`${stars * 10} מתוך ${stars * 10}`);
  await axe(page, 'stars end');
  // ״שוב״ – נשארו כרטיסים
  await press(page, page.getByTestId('again'));
  await expect(game).toHaveAttribute('data-phase', 'play');
  // יציאה באמצע סבב לא שורפת כרטיס
  await press(page, page.getByTestId('exit'));
  await expect(page.getByTestId('break-zone')).toBeVisible();
  expect((await profile(page)).profile.breakTickets.available).toBe(2);
  await expectNoLeftovers(page, base);
});

test('17: Star Catcher (challenge) – exactly 30 seconds, keys 1–3 catch the lowest item, score saved per mode', async ({ page }) => {
  test.setTimeout(90_000);
  await page.clock.install();
  await readyChild(page, 'אתגר כוכבים');
  const xp0 = (await profile(page)).profile.totalXp;
  await openFromZone(page, 'starCatcher');
  await page.getByTestId('mode-challenge').focus();
  await page.keyboard.press('Space');
  await press(page, page.getByTestId('game-start'));
  const ch = page.getByTestId('stars-challenge');
  await expect(ch).toBeVisible();
  let caught = 0;
  for (let i = 0; i < 60 && caught < 3; i++) {
    await page.clock.runFor(400);
    const star = ch.locator('[data-item="star"]').first();
    if (!(await star.count())) continue;
    const col = Number(await star.getAttribute('data-col'));
    // רק אם הכוכב הוא הנמוך בטור שלו
    const lowest = await ch.locator(`[data-col="${col}"]`).evaluateAll((els) => els.sort((a, b) => parseFloat((b as HTMLElement).style.top) - parseFloat((a as HTMLElement).style.top))[0]?.getAttribute('data-item'));
    if (lowest !== 'star') continue;
    const before = Number(await ch.getAttribute('data-score'));
    await page.keyboard.press(String(col + 1));
    await expect.poll(async () => Number(await ch.getAttribute('data-score'))).toBe(before + 10);
    caught++;
  }
  expect(caught).toBe(3);
  await page.clock.runFor(31_000);
  const p = await expectBreakEnd(page, 'starCatcher:challenge', xp0, 2);
  expect(p.profile.gameHighScores['starCatcher:challenge']).toBeGreaterThanOrEqual(30);
  expect(p.profile.gameHighScores['starCatcher:calm']).toBeUndefined();
});

test('17: Breakout – launch with the keyboard, three balls, game over stops immediately, best and ticket', async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.install();
  await readyChild(page, 'לבנים', 1);
  const xp0 = (await profile(page)).profile.totalXp;
  const game = await openFromZone(page, 'breakout');
  await press(page, page.getByTestId('game-start'));
  const b = page.getByTestId('breakout');
  await expect(b).toHaveAttribute('data-phase', 'aim');
  await axe(page, 'breakout play');
  // מחבט לפינה (חץ ממושך) ושיגור ברווח – הכדורים יוצאים
  await page.keyboard.down('ArrowLeft');
  for (let ball = 0; ball < 3; ball++) {
    await expect(b).toHaveAttribute('data-phase', 'aim');
    await page.getByTestId('breakout-canvas').focus();
    await page.keyboard.press('Space');
    await expect(b).toHaveAttribute('data-phase', 'play');
    if (ball === 0) {
      await pauseAndResume(page);
      await page.keyboard.down('ArrowLeft');
    }
    for (let i = 0; i < 60; i++) {
      await page.clock.runFor(1000);
      const ph = (await game.getAttribute('data-phase')) === 'end' ? 'end' : await b.getAttribute('data-phase');
      if (ph !== 'play') break;
    }
  }
  await page.keyboard.up('ArrowLeft');
  await expect(game).toHaveAttribute('data-phase', 'end');
  await expect(page.getByRole('heading', { name: /המשחק נגמר|ניצחתם/ })).toBeVisible();
  await expectBreakEnd(page, 'breakout:solo', xp0, 0);
  // הכרטיס האחרון נוצל: אין ״שוב״, יש דרך ישירה לאימון קצר
  await expect(page.getByTestId('again')).toHaveCount(0);
  await expect(page.getByTestId('short-training')).toBeVisible();
  await axe(page, 'breakout end');
});

test('17: Snake – start with Space, closed walls, crash ends the game, best per speed, ticket', async ({ page }) => {
  test.setTimeout(90_000);
  await page.clock.install();
  await readyChild(page, 'נחש');
  const xp0 = (await profile(page)).profile.totalXp;
  const game = await openFromZone(page, 'snake');
  await page.getByTestId('speed-fast').focus();
  await page.keyboard.press('Space');
  await page.getByTestId('walls-closed').focus();
  await page.keyboard.press('Space');
  await press(page, page.getByTestId('game-start'));
  const s = page.getByTestId('snake');
  await expect(s).toHaveAttribute('data-started', 'false');
  await page.getByTestId('snake-canvas').focus();
  await page.keyboard.press('Space');
  await expect(s).toHaveAttribute('data-started', 'true');
  await axe(page, 'snake play');
  await pauseAndResume(page);
  // פנייה של 180° בשתי הקשות באותו צעד לא הורגת את הנחש
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  await page.clock.runFor(200);
  for (let i = 0; i < 40 && (await game.getAttribute('data-phase')) !== 'end'; i++) await page.clock.runFor(500);
  await expect(game).toHaveAttribute('data-phase', 'end');
  await expect(page.getByText(/פגע ב(קיר|זנב)/)).toBeVisible();
  await expectBreakEnd(page, 'snake:fast', xp0, 2);
  expect((await profile(page)).profile.gameHighScores['snake:calm']).toBeUndefined();
});

test('17: Pong – difficulty, first to 5, scoreboard, point difference best and win counter, ticket', async ({ page }) => {
  test.setTimeout(150_000);
  await page.clock.install();
  await readyChild(page, 'פונג');
  const xp0 = (await profile(page)).profile.totalXp;
  const game = await openFromZone(page, 'pong');
  await expect(page.getByTestId('level-easy')).toBeChecked();
  await page.getByTestId('level-hard').focus();
  await page.keyboard.press('Space');
  await press(page, page.getByTestId('game-start'));
  await expect(page.getByTestId('pong-board')).toContainText('השחקן');
  await expect(page.getByTestId('pong-board')).toContainText('המחשב');
  await axe(page, 'pong play');
  await pauseAndResume(page);
  // השחקן לא זז: המחשב מנצח 5 – משהו
  for (let i = 0; i < 200 && (await game.getAttribute('data-phase')) !== 'end'; i++) await page.clock.runFor(1000);
  await expect(game).toHaveAttribute('data-phase', 'end');
  const board = page.getByTestId('pong-result');
  await expect(board).toBeVisible();
  const p = await expectBreakEnd(page, 'pong:hard', xp0, 2);
  const diff = p.profile.gameHighScores['pong:hard'];
  expect(diff).toBeLessThanOrEqual(0);
  await expect(page.getByTestId('final-score')).toContainText(`הפרש נקודות: ${diff}`);
  expect(p.profile.gameHighScores['pong:wins:hard']).toBeUndefined();
  // המכל מאפשר גלילה אנכית
  await press(page, page.getByTestId('again'));
  await expect(page.getByTestId('pong-box')).toHaveCSS('touch-action', 'pan-y');
});

for (const id of ['breakout', 'snake', 'pong', 'starCatcher'] as const) {
  test(`17: ${id} – exit mid-round leaves no timers, drawing loop, sound or speech, and keeps the ticket`, async ({ page }) => {
    await page.addInitScript(TRACK);
    await readyChild(page, `יציאה ${id}`);
    await openFromZone(page, id);
    if (id === 'starCatcher') {
      await page.getByTestId('mode-challenge').focus();
      await page.keyboard.press('Space');
    }
    const base: number[] = await page.evaluate(() => [...(window as unknown as { __res: { intervals: Set<number> } }).__res.intervals]);
    await press(page, page.getByTestId('game-start'));
    await page.keyboard.press('Space');
    await page.waitForTimeout(1500);
    await press(page, page.getByTestId('exit'));
    await expect(page.getByTestId('break-zone')).toBeVisible();
    expect((await profile(page)).profile.breakTickets.available).toBe(3);
    await expectNoLeftovers(page, base);
  });
}
