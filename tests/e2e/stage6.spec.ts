import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createChild } from './helpers';

/**
 * שלב 6 – בדיקה 17 לחמשת משחקי הלמידה ולהפסקה בתנועה: פתיחה מלוח התרגול, הוראות, משחק בפועל במקלדת,
 * השהיה, סיום, ניקוד, שיא (לכל מצב ורמה), 5 נקודות לילד ולקיפלי פעם אחת בסבב, התחלה מחדש ויציאה –
 * ואחרי יציאה לא נשאר טיימר, לולאת ציור, שמע או הקראה.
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

async function typeInto(page: Page, loc: Locator, text: string) {
  await loc.focus();
  await page.keyboard.type(text);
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

async function baseline(page: Page): Promise<number[]> {
  return page.evaluate(() => [...(window as unknown as { __res: { intervals: Set<number> } }).__res.intervals]);
}

/** אחרי יציאה: אין טיימרים, לולאת ציור, צלילים או הקראה שנשארו מהמשחק */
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

/** פתיחה מלוח התרגול, הוראות, דילוג על ההדגמה ובדיקת נגישות */
async function openGame(page: Page, id: string) {
  await page.goto('./#/home');
  await press(page, page.getByTestId('open-games'));
  await expect(page.getByTestId('practice-menu')).toBeVisible();
  await press(page, page.getByTestId(`open-${id}`));
  const game = page.getByTestId('minigame');
  await expect(game).toHaveAttribute('data-game', id);
  await expect(game).toHaveAttribute('data-phase', 'intro');
  await expect(page.getByTestId('game-intro')).toContainText('ההוראה');
  // להפסקה בתנועה אין הדגמה: קיפלי מראה כל תנועה בזמן אמת
  if (id !== 'movement') {
    await press(page, page.getByTestId('skip-demo'));
    await expect(page.getByTestId('game-demo')).toHaveCount(0);
  }
  await axe(page, `${id} intro`);
  return game;
}

async function pauseAndResume(page: Page) {
  await press(page, page.getByTestId('pause'));
  await expect(page.getByRole('dialog', { name: 'המשחק מושהה' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** סיום: ניקוד, שיא, 5 נקודות לילד ולקיפלי ושמירת השיא במפתח של המצב */
async function expectEnd(page: Page, score: string, bestKey: string, bestValue: number, xp0: number, id: string) {
  await expect(page.getByTestId('minigame')).toHaveAttribute('data-phase', 'end');
  await expect(page.getByTestId('final-score')).toContainText(score);
  await expect(page.getByTestId('best')).toContainText(score);
  await expect(page.getByTestId('xp-line')).toContainText('5 נקודות');
  await axe(page, `${id} end`);
  const p = await profile(page);
  expect(p.profile.totalXp).toBe(xp0 + 5);
  expect(p.profile.kifli.evolutionPoints).toBe(xp0 + 5);
  expect(p.profile.gameHighScores[bestKey]).toBe(bestValue);
}

/** התחלה מחדש, יציאה באמצע הסבב – הנקודות נרשמו פעם אחת בלבד, ולא נשאר דבר רץ */
async function againThenExit(page: Page, base: number[]) {
  const xp = (await profile(page)).profile.totalXp;
  await press(page, page.getByTestId('again'));
  await expect(page.getByTestId('minigame')).toHaveAttribute('data-phase', /play|intro/);
  await press(page, page.getByTestId('exit'));
  await expect(page.getByTestId('practice-menu')).toBeVisible();
  expect((await profile(page)).profile.totalXp).toBe(xp);
  await expectNoLeftovers(page, base);
}

/* ---------------- מרוץ הניאון ---------------- */

async function laneOf(page: Page, value: string) {
  const values = await page.getByTestId('race-answers').locator('[data-value]').evaluateAll((els) => els.map((e) => e.getAttribute('data-value')));
  return values.indexOf(value) + 1;
}

test('17: Neon Raceway (calm) – start blocked without tables, keyboard play, correction, pause, score, best, XP, exit', async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript(TRACK);
  await createChild(page, 'מרוץ');
  const xp0 = (await profile(page)).profile.totalXp;
  const game = await openGame(page, 'raceway');
  await expect(page.getByTestId('mode-calm')).toBeChecked();

  // בלי לוחות אין התחלה – והסיבה כתובה
  for (const b of await page.getByRole('button', { pressed: true }).all()) await press(page, b);
  await expect(page.getByTestId('game-start')).toBeDisabled();
  await expect(page.getByTestId('start-blocked')).toBeVisible();
  await press(page, page.getByTestId('all-tables'));
  const base = await baseline(page);
  await press(page, page.getByTestId('game-start'));
  await expect(game).toHaveAttribute('data-phase', 'play');

  const race = page.getByTestId('race');
  for (let gate = 0; gate < 8; gate++) {
    await expect(race).toHaveAttribute('data-row', /.+/);
    const row = (await race.getAttribute('data-row'))!;
    const answer = (await race.getAttribute('data-answer'))!;
    const lane = await laneOf(page, answer);
    if (gate === 0) {
      // טעות בשער הראשון: עוצרים לפני השער, ציור עזרה ותיקון (5 במקום 10)
      await page.keyboard.press(String((lane % 3) + 1));
      await expect(race).toHaveAttribute('data-waiting', 'correction', { timeout: 15_000 });
      await expect(page.getByTestId('race-help')).toBeVisible();
      await axe(page, 'raceway play');
      await pauseAndResume(page);
    }
    await page.keyboard.press(String(lane));
    await page.waitForFunction((r) => {
      const el = document.querySelector('[data-testid=race]');
      return !el || el.getAttribute('data-row') !== r;
    }, row, { timeout: 20_000 });
  }
  await expect(page.getByTestId('race-summary')).toBeVisible();
  await expect(page.getByTestId('race-practice').locator('li')).toHaveCount(1);
  await expectEnd(page, '75 מתוך 80', 'raceway:calm', 75, xp0, 'raceway');
  await againThenExit(page, base);
});

/* ---------------- מסיבת הבלונים ---------------- */

test('17: Balloon Party (calm) – mark, explain a wrong pick, fix, six screens, score per base, XP, exit', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(TRACK);
  await createChild(page, 'בלונים');
  const xp0 = (await profile(page)).profile.totalXp;
  const game = await openGame(page, 'balloons');
  await press(page, page.getByTestId('base-3'));
  await expect(page.getByTestId('base-3')).toHaveAttribute('aria-pressed', 'true');
  const base = await baseline(page);
  await press(page, page.getByTestId('game-start'));
  await expect(game).toHaveAttribute('data-phase', 'play');

  const calm = page.getByTestId('balloons-calm');
  for (let i = 0; i < 6; i++) {
    await expect(calm).toHaveAttribute('data-index', String(i));
    const targets = (await calm.getAttribute('data-targets'))!.split(',');
    if (i === 0) {
      // בלון שגוי: הסבר, ואפשר לבטל ולתקן – המסך כבר לא שווה 10
      const ids = await calm.locator('[data-balloon]').evaluateAll((els) => els.map((e) => e.getAttribute('data-balloon')!));
      const bad = ids.find((x) => !targets.includes(x))!;
      await press(page, calm.locator(`[data-balloon="${bad}"]`));
      await press(page, page.getByTestId('balloons-check'));
      await expect(page.getByTestId('balloons-feedback')).not.toBeEmpty();
      await axe(page, 'balloons play');
      await pauseAndResume(page);
      await press(page, calm.locator(`[data-balloon="${bad}"]`));
      await expect(calm.locator(`[data-balloon="${bad}"]`)).toHaveAttribute('aria-pressed', 'false');
    }
    for (const t of targets) await press(page, calm.locator(`[data-balloon="${t}"]`));
    await press(page, page.getByTestId('balloons-check'));
    await expect(page.getByTestId('balloons-next')).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expectEnd(page, '50 מתוך 60', 'balloons:calm:3', 50, xp0, 'balloons');
  await againThenExit(page, base);
});

test('17: Balloon Party (challenge) – 30 seconds, typed pops, score saved separately from calm', async ({ page }) => {
  test.setTimeout(90_000);
  await page.clock.install();
  await createChild(page, 'אתגר');
  const xp0 = (await profile(page)).profile.totalXp;
  await openGame(page, 'balloons');
  await press(page, page.getByTestId('base-5'));
  await page.getByTestId('mode-challenge').focus();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('mode-challenge')).toBeChecked();
  await press(page, page.getByTestId('game-start'));
  const ch = page.getByTestId('balloons-challenge');
  await expect(ch).toBeVisible();
  let popped = 0;
  for (let guard = 0; guard < 40 && popped < 3; guard++) {
    await page.clock.runFor(500);
    const t = ch.locator('[data-flying][data-target="yes"]').first();
    if (!(await t.count())) continue;
    const v = (await t.getAttribute('data-flying'))!;
    const before = Number(await ch.getAttribute('data-score'));
    await typeInto(page, page.getByTestId('balloons-type'), v);
    await expect.poll(async () => Number(await ch.getAttribute('data-score'))).toBeGreaterThan(before);
    popped++;
  }
  expect(popped).toBe(3);
  // מספר שאינו בשמיים: הסבר, בלי שינוי בניקוד
  const sc = await ch.getAttribute('data-score');
  await typeInto(page, page.getByTestId('balloons-type'), '97');
  await expect(page.getByTestId('balloons-feedback')).toContainText('אין עכשיו בלון 97');
  await expect(ch).toHaveAttribute('data-score', sc!);
  await page.clock.runFor(31_000);
  await expect(page.getByTestId('minigame')).toHaveAttribute('data-phase', 'end');
  const score = Number((await page.getByTestId('final-score').textContent())!.replace(/\D/g, ''));
  expect(score).toBeGreaterThanOrEqual(30);
  await expect(page.getByTestId('xp-line')).toContainText('5 נקודות');
  const p = await profile(page);
  expect(p.profile.totalXp).toBe(xp0 + 5);
  expect(p.profile.gameHighScores['balloons:challenge:5']).toBe(score);
  expect(p.profile.gameHighScores['balloons:calm:5']).toBeUndefined();
});

/* ---------------- סיפורי כפל ---------------- */

test('17: Word Problems (guided) – sought, expression, answer (choice and typing), unit, score, best, XP, exit', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(TRACK);
  await createChild(page, 'סיפורים');
  const xp0 = (await profile(page)).profile.totalXp;
  const game = await openGame(page, 'stories');
  await expect(page.getByTestId('story-mode-guided')).toBeChecked();
  const base = await baseline(page);
  await press(page, page.getByTestId('game-start'));
  await expect(game).toHaveAttribute('data-phase', 'play');

  const story = page.getByTestId('story');
  const pickRight = async (testId: string) => {
    const box = page.getByTestId(testId);
    await press(page, box.locator(`[data-choice="${await box.getAttribute('data-correct')}"]`));
  };
  for (let i = 0; i < 5; i++) {
    await expect(page.getByTestId('story-of')).toContainText(`${i + 1}`);
    await expect(story).toHaveAttribute('data-step', 'sought');
    if (i === 0) {
      // טעות אחת: הסבר והסיפור שווה 5
      const box = page.getByTestId('story-sought');
      const c = await box.getAttribute('data-correct');
      await press(page, box.locator(`[data-choice]:not([data-choice="${c}"])`).first());
      await expect(page.getByTestId('story-feedback')).not.toBeEmpty();
      await axe(page, 'stories play');
      await pauseAndResume(page);
    }
    // הציור לא עונה על ״מה מחפשים?״: הוא מופיע רק אחרי השלב הזה
    await expect(page.getByTestId('story-drawing')).toHaveCount(0);
    await pickRight('story-sought');
    await expect(story).toHaveAttribute('data-step', 'expr');
    await expect(page.getByTestId('story-drawing')).toBeVisible();
    await pickRight('story-expr');
    await expect(story).toHaveAttribute('data-step', 'solve');
    if (i === 1) {
      await press(page, page.getByTestId('story-toggle-typing'));
      await typeInto(page, page.getByTestId('story-typed'), (await story.getAttribute('data-answer'))!);
    } else await pickRight('story-answers');
    await expect(story).toHaveAttribute('data-step', 'unit');
    await pickRight('story-units');
    await expect(page.getByTestId('story-next')).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expectEnd(page, '45 מתוך 50', 'stories:guided', 45, xp0, 'stories');
  await againThenExit(page, base);
});

/* ---------------- זיכרון משפחות ---------------- */

async function playMemoryRound(page: Page, mismatch: boolean) {
  const mem = page.getByTestId('memory');
  const cards = mem.locator('[data-card]');
  await expect(cards).toHaveCount(12);
  const pairs = await cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-pair')!));
  // מעבר בחצים בין הקלפים (מוקד נודד) ובחירה ב־Enter
  await cards.first().focus();
  await page.keyboard.press('ArrowLeft');
  await expect(cards.nth(1)).toBeFocused();
  if (mismatch) {
    const j = pairs.findIndex((p) => p !== pairs[0]);
    await press(page, cards.nth(0));
    await press(page, cards.nth(j));
    await expect(page.getByTestId('memory-feedback')).not.toBeEmpty();
  }
  const done = new Set<number>();
  for (let i = 0; i < 12; i++) {
    if (done.has(i)) continue;
    const j = pairs.findIndex((p, k) => k !== i && p === pairs[i]);
    await press(page, cards.nth(i));
    await press(page, cards.nth(j));
    done.add(i).add(j);
  }
  await expect(page.getByTestId('memory-next')).toBeFocused();
}

test('17: Family Memory – three graded rounds, arrows, accuracy score, best, XP; two players get no XP', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(TRACK);
  await createChild(page, 'זיכרון');
  const xp0 = (await profile(page)).profile.totalXp;
  const game = await openGame(page, 'memory');
  const base = await baseline(page);
  await press(page, page.getByTestId('game-start'));
  await expect(game).toHaveAttribute('data-phase', 'play');
  for (let r = 1; r <= 3; r++) {
    await expect(page.getByTestId('memory')).toHaveAttribute('data-level', String(r));
    await playMemoryRound(page, r === 1);
    if (r === 1) {
      await axe(page, 'memory play');
      await pauseAndResume(page);
    }
    await press(page, page.getByTestId('memory-next'));
  }
  // 18 זוגות ב־19 תורות: דיוק 95
  await expectEnd(page, '95 מתוך 100', 'memory:solo', 95, xp0, 'memory');
  await againThenExit(page, base);

  // שני שחקנים על מכשיר אחד: תורות, ספירה לכל שחקן, בלי נקודות ובלי שיא
  await page.goto('./#/play?id=memory');
  await press(page, page.getByTestId('pair-mode'));
  await page.keyboard.press('Space');
  await expect(page.getByTestId('pair-mode')).toBeChecked();
  await press(page, page.getByTestId('game-start'));
  await expect(page.getByTestId('memory-turn')).toContainText('שחקן א׳');
  for (let r = 1; r <= 3; r++) {
    await playMemoryRound(page, r === 1);
    if (r === 1) await expect(page.getByTestId('memory-turn')).toContainText('שחקן ב׳');
    await press(page, page.getByTestId('memory-next'));
  }
  await expect(page.getByTestId('memory-summary')).toContainText('שחקן ב׳ מצא יותר זוגות');
  await expect(page.getByTestId('xp-line')).toContainText('בזוג');
  const p = await profile(page);
  expect(p.profile.totalXp).toBe(xp0 + 5);
  expect(p.profile.gameHighScores['memory:solo']).toBe(95);
});

/* ---------------- חוקרי לוח המאה ---------------- */

async function colorNumbers(page: Page, nums: number[]) {
  const grid = page.getByTestId('hundred-grid');
  for (const n of nums) await press(page, grid.locator(`[data-n="${n}"]`));
}

test('17: Hundred Chart Explorers – color multiples, pattern, common multiples, number in 4 tables, score, XP, exit', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(TRACK);
  await createChild(page, 'לוח');
  const xp0 = (await profile(page)).profile.totalXp;
  const game = await openGame(page, 'hundred');
  const base = await baseline(page);
  await press(page, page.getByTestId('game-start'));
  await expect(game).toHaveAttribute('data-phase', 'play');
  const task = page.getByTestId('hundred-task');

  // משימה 1: צביעת הכפולות של 4 (סבב ראשון), בדיקה עם מספר חסר – ואז דפוס
  await expect(task).toHaveAttribute('data-task', '0');
  const exp1 = (await task.getAttribute('data-expected'))!.split(',').map(Number);
  expect(exp1[0]).toBe(4);
  await colorNumbers(page, exp1.slice(1));
  await press(page, page.getByTestId('hundred-check'));
  await expect(page.getByTestId('hundred-feedback')).toContainText('חסר עוד מספר אחד');
  await colorNumbers(page, [exp1[0]!]);
  // מעבר בחצים בלוח
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('hundred-grid').locator('[data-n="5"]')).toBeFocused();
  await axe(page, 'hundred play');
  await press(page, page.getByTestId('hundred-check'));
  const pattern = page.getByTestId('hundred-pattern');
  await press(page, pattern.locator(`[data-choice="${await task.getAttribute('data-pattern')}"]`));
  await pauseAndResume(page);
  await press(page, page.getByTestId('next-task'));

  // משימה 2: כפולות משותפות של 3 ו־4 – אחרי רמז (5)
  await expect(task).toHaveAttribute('data-task', '1');
  await press(page, page.getByTestId('hint'));
  await colorNumbers(page, (await task.getAttribute('data-expected'))!.split(',').map(Number));
  await press(page, page.getByTestId('hundred-check'));
  await press(page, page.getByTestId('next-task'));

  // משימה 3: מספר שמופיע ב־4 לוחות לפחות; קודם מספר שלא מתאים
  await expect(task).toHaveAttribute('data-task', '2');
  await colorNumbers(page, [7]);
  await press(page, page.getByTestId('hundred-check'));
  await expect(page.getByTestId('hundred-feedback')).toContainText('7');
  await colorNumbers(page, [Number(await task.getAttribute('data-example'))]);
  await press(page, page.getByTestId('hundred-check'));
  await press(page, page.getByTestId('next-task'));

  await expectEnd(page, '25 מתוך 30', 'hundred:solo', 25, xp0, 'hundred');
  await againThenExit(page, base);
});

/* ---------------- הפסקה בתנועה ---------------- */

test('17: Movement break – six moves of 10 seconds, pause stops the clock, no points; exit leaves nothing running', async ({ page }) => {
  test.setTimeout(90_000);
  await page.clock.install();
  await createChild(page, 'תנועה');
  const xp0 = (await profile(page)).profile.totalXp;
  const game = await openGame(page, 'movement');
  await press(page, page.getByTestId('game-start'));
  const mv = page.getByTestId('movement');
  await expect(mv).toHaveAttribute('data-index', '0');
  await axe(page, 'movement play');
  await page.clock.runFor(10_500);
  await expect(mv).toHaveAttribute('data-index', '1');
  // השהיה עוצרת את הזמן
  await press(page, page.getByTestId('pause'));
  const left = await page.getByTestId('move-left').textContent();
  await page.clock.runFor(5_000);
  await expect(page.getByTestId('move-left')).toHaveText(left!);
  await page.keyboard.press('Escape');
  await page.clock.runFor(50_000);
  await expect(game).toHaveAttribute('data-phase', 'end');
  await expect(page.getByTestId('final-score')).toHaveCount(0);
  await axe(page, 'movement end');
  expect((await profile(page)).profile.totalXp).toBe(xp0);
});

test('17: Movement break – exit mid-way stops timers, drawing loops and speech', async ({ page }) => {
  await page.addInitScript(TRACK);
  await createChild(page, 'יציאה');
  await openGame(page, 'movement');
  const base = await baseline(page);
  await press(page, page.getByTestId('game-start'));
  await expect(page.getByTestId('movement')).toBeVisible();
  await page.waitForTimeout(1200);
  await press(page, page.getByTestId('exit'));
  await expect(page.getByTestId('practice-menu')).toBeVisible();
  await expectNoLeftovers(page, base);
});

test('6: the practice board recommends tables and shows best scores per game', async ({ page }) => {
  await createChild(page, 'לוח תרגול');
  await page.goto('./#/practice');
  await expect(page.getByTestId('practice-recommended')).not.toBeEmpty();
  for (const id of ['raceway', 'balloons', 'stories', 'memory', 'hundred', 'movement']) await expect(page.getByTestId(`open-${id}`)).toBeVisible();
  await axe(page, 'practice board');
});
