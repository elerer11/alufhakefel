import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createChild, patchProfile } from './helpers';

/**
 * שלב 5 – בדיקת קבלה: כל תחנה וכל משחק אפשר לסיים במקלדת בלבד (פוקוס + Enter / הקלדה, בלי עכבר ובלי מגע),
 * ובדיקה 17 למשחקי החשיבה, לקיפלי מתייעץ ולללמד את קיפלי: פתיחה, הוראות, קלט, משחק בפועל, השהיה, סיום,
 * ניקוד, שיא, יציאה והתחלה מחדש – ואחרי יציאה לא נשאר טיימר, לולאת ציור, שמע או הקראה.
 */

/** מעקב משאבים: טיימרים, לולאות ציור וצלילים פעילים */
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

async function typeInto(page: Page, loc: Locator, text: string, enter = true) {
  await loc.focus();
  await page.keyboard.type(text);
  if (enter) await page.keyboard.press('Enter');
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

/** פותר את החלק הנוכחי בשיעור – במקלדת בלבד */
async function solvePart(page: Page) {
  const num = page.getByTestId('number-part');
  const choice = page.getByTestId('choice-part');
  const dist = page.getByTestId('distribute-part');
  const jumps = page.getByTestId('jumps-part');
  const build = page.getByTestId('build-part');
  const rotate = page.getByTestId('rotate-part');
  const split = page.getByTestId('split-part');
  await expect(num.or(choice).or(dist).or(jumps).or(build).or(rotate).or(split).first()).toBeVisible();
  if (await num.isVisible()) {
    // ניסיון שגוי קודם – התשובה נשארת וניתנת לתיקון
    const exp = (await num.getAttribute('data-expected'))!;
    const input = num.getByTestId('answer-input');
    await typeInto(page, input, String(Number(exp) + 1));
    await expect(num.getByRole('status')).not.toBeEmpty();
    await input.focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('Backspace');
    await typeInto(page, input, exp);
  } else if (await choice.isVisible()) {
    const c = (await choice.getAttribute('data-correct'))!;
    await press(page, c === 'any' ? choice.locator('[data-choice]').first() : choice.locator(`[data-choice="${c}"]`));
  } else if (await dist.isVisible()) {
    const total = Number(await dist.getAttribute('data-total'));
    const b = Number(await dist.getAttribute('data-baskets'));
    for (let k = 0; k < total / b; k++) for (let i = 0; i < b; i++) await press(page, dist.getByTestId(`basket-add-${i}`));
  } else if (await jumps.isVisible()) {
    const t = Number(await jumps.getAttribute('data-target'));
    for (let i = 0; i < t; i++) await press(page, jumps.getByTestId('jump-add'));
  } else if (await build.isVisible()) {
    for (const [what, add, rem] of [['rows', 'add-row', 'remove-row'], ['cols', 'add-col', 'remove-col']] as const) {
      const target = Number(await build.getAttribute(`data-${what}`));
      for (let i = 0; i < 12; i++) {
        const cur = Number(await build.getAttribute(`data-cur-${what}`));
        if (cur === target) break;
        await press(page, build.getByTestId(cur < target ? add : rem));
      }
    }
  } else if (await rotate.isVisible()) {
    await press(page, rotate.getByTestId('rotate'));
  } else {
    await solveSplit(page, split);
  }
}

async function solveSplit(page: Page, split: Locator) {
  const rows = Number(await split.getAttribute('data-rows'));
  const cols = Number(await split.getAttribute('data-cols'));
  const slider = split.getByTestId('cut-slider');
  if (await slider.count()) {
    // הזזת קו החלוקה במקלדת (חץ)
    const before = Number(await split.getAttribute('data-split'));
    await slider.focus();
    await page.keyboard.press(before > 1 ? 'ArrowUp' : 'ArrowDown');
    await expect(split).not.toHaveAttribute('data-split', String(before));
  }
  const p = Number(await split.getAttribute('data-split'));
  await typeInto(page, split.getByTestId('split-p1'), String(p * cols), false);
  await typeInto(page, split.getByTestId('split-p2'), String((rows - p) * cols), false);
  await typeInto(page, split.getByTestId('split-sum'), String(rows * cols));
}

const KNOWN = `for (const k of ['7_8', '6_9', '3_4']) { env.pairs[k].masteryState = 'independent'; }`;

const LESSONS = ['equal_groups', 'jumps', 'ones_tens', 'twos_fives', 'threes_fours', 'sixes_sevens', 'eights_nines', 'squares', 'families', 'compare', 'zero', 'missing_box', 'division_meanings', 'compare_products', 'same_product', 'tens_bridge'];

test('5: every Lab station, the zero lesson and every extension can be finished with the keyboard', async ({ page }) => {
  test.setTimeout(240_000);
  await createChild(page, 'מעבדה');
  await patchProfile(page, KNOWN);
  await page.goto('./#/home');
  await press(page, page.getByTestId('open-lab'));
  await expect(page.getByTestId('lab-home')).toBeVisible();
  await expect(page.getByTestId('recommendation')).toContainText('קבוצות שוות');
  await axe(page, 'lab home');
  for (const id of LESSONS) {
    await page.goto(`./#/lesson?id=${id}`);
    const lesson = page.getByTestId('lesson');
    await expect(lesson).toHaveAttribute('data-lesson', id);
    await expect(page.getByTestId('example')).toBeVisible();
    // הדוגמה נעצרת ומתקדמת בלחיצה
    await press(page, page.getByTestId('example-play'));
    if (id === 'sixes_sevens') await axe(page, `${id} example`);
    await press(page, page.getByTestId('lesson-me'));
    for (let guard = 0; guard < 20; guard++) {
      if ((await lesson.getAttribute('data-phase')) === 'done') break;
      await solvePart(page);
      if (id === 'sixes_sevens' && guard === 0) await axe(page, `${id} split`);
      await press(page, page.getByTestId('lesson-next'));
    }
    await expect(page.getByTestId('lesson-done')).toHaveAttribute('data-completed', 'true');
  }
  const p = await profile(page);
  for (const id of LESSONS) expect(p.profile.labProgress[id]?.completions, id).toBe(1);
  // תחנה 6: הדרך המועדפת נשמרה; הפירוק המאומת נספר לזוג
  expect(p.profile.labProgress.sixes_sevens.choice).toBe('5+2');
  expect(Object.keys(p.pairs['7_8'].strategyUses).length).toBeGreaterThan(0);
  // חזרה בהמשך: הכרטיס מראה מועד חזרה
  await page.goto('./#/lab');
  await expect(page.getByTestId('lesson-equal_groups')).toContainText('הושלמה פעם אחת');
});

test('5: skipping a step does not record the station as completed', async ({ page }) => {
  await createChild(page, 'דילוג');
  await page.goto('./#/lesson?id=jumps');
  await press(page, page.getByTestId('lesson-me'));
  for (let i = 0; i < 10; i++) {
    if ((await page.getByTestId('lesson').getAttribute('data-phase')) === 'done') break;
    await press(page, page.getByTestId('lesson-skip'));
  }
  await expect(page.getByTestId('lesson-done')).toHaveAttribute('data-completed', 'false');
  expect((await profile(page)).profile.labProgress.jumps).toBeUndefined();
});

/* ---------------- משחקים ---------------- */

async function solveArchitect(page: Page) {
  const t = page.getByTestId('architect-task');
  const level = await t.getAttribute('data-level');
  const n = Number(await t.getAttribute('data-n'));
  const setDims = async (r: number, c: number) => {
    for (const [what, v] of [['rows', r], ['cols', c]] as const) {
      const cur = () => t.getByText(new RegExp(what === 'rows' ? '^שורות: \\d+$' : '^בכל שורה: \\d+$'));
      for (let i = 0; i < 12; i++) {
        const now = Number((await cur().textContent())!.replace(/\D/g, ''));
        if (now === v) break;
        await press(page, t.getByTestId(now < v ? `${what}-more` : `${what}-less`));
      }
    }
    await press(page, t.getByTestId('build'));
  };
  if (level === '1') {
    const [r, c] = (await t.getAttribute('data-target'))!.split('x').map(Number);
    await setDims(r!, c!);
  } else if (level === '2') {
    let r = 2;
    while (n % r !== 0 || n / r > 10) r++;
    await setDims(r, n / r);
  } else {
    const all = (await t.getAttribute('data-target'))!.split(',').map((x) => x.split('x').map(Number));
    // מלבן מסובב מקבל הסבר על חוק החילוף ולא נספר
    await setDims(all[0]![1]!, all[0]![0]!);
    for (const [r, c] of all) await setDims(r!, c!);
    if (all[0]![0] !== all[0]![1]) await expect(t.getByTestId('found-count')).toContainText(`נמצאו ${all.length} מתוך ${all.length}`);
  }
}

async function solveBridge(page: Page) {
  await solveSplit(page, page.getByTestId('split-part'));
  await expect(page.getByTestId('bridge-crossed')).toBeVisible();
}

async function solveDetective(page: Page) {
  const t = page.getByTestId('detective-task');
  const ans = (await t.getAttribute('data-answer'))!;
  if (ans === 'times') {
    await press(page, t.locator('[data-choice="plus"]'));
    await expect(t.getByRole('status')).toContainText('לא מתאר');
    await press(page, t.locator('[data-choice="times"]'));
    return;
  }
  const v = Number(ans);
  for (const [place, d] of [['tens', Math.floor(v / 10)], ['ones', v % 10]] as const) {
    await t.getByTestId(`${place}-digit`).focus();
    await page.keyboard.press(String(d));
  }
  if (await t.getByTestId('check-clues').count()) {
    await press(page, t.getByTestId('check-clues'));
    await expect(t.getByTestId('evidence')).not.toContainText('לא מתקיים');
  }
  await press(page, t.getByTestId('open-lock'));
  await expect(t.getByRole('status')).toContainText('המנעול נפתח');
}

async function solveConsult(page: Page) {
  const t = page.getByTestId('consult-task');
  const fits = (await t.getAttribute('data-fits')) === 'true';
  await press(page, t.getByTestId(fits ? 'fits' : 'not-fits'));
  await press(page, t.getByTestId('draw-plus'));
  await expect(t.getByText('שתי קבוצות בלבד')).toBeVisible();
  await press(page, t.getByTestId('draw-groups'));
  await press(page, t.locator(`[data-reason="${await t.getAttribute('data-reason')}"]`));
  await expect(t.getByText('תודה!')).toBeVisible();
}

async function solveTeach(page: Page) {
  const anchor = page.getByTestId('teach-anchor');
  const mark = page.getByTestId('teach-mark');
  const cards = page.getByTestId('teach-cards');
  await expect(anchor.or(mark).or(cards)).toBeVisible();
  if (await anchor.isVisible()) {
    await press(page, anchor.locator('[data-anchor="right"]'));
  } else if (await mark.isVisible()) {
    for (const row of await mark.locator('[data-mark="yes"]').all()) await press(page, row);
    await press(page, mark.getByTestId('mark-check'));
  } else {
    // צעד חסר: קיפלי טועה בדיוק בצעד החסר
    await press(page, cards.locator('[data-card="s0"]'));
    await press(page, cards.locator('[data-card="s2"]'));
    await press(page, cards.getByTestId('kifli-try'));
    await expect(cards.getByTestId('kifli-result')).toContainText('חסר צעד');
    await press(page, cards.locator('[data-card="s1"]'));
    await press(page, cards.getByTestId('kifli-try'));
    await expect(cards.getByTestId('kifli-result')).toContainText('לפני שחישב');
    await press(page, cards.getByTestId('plan').locator('li').last().getByRole('button').first());
    await press(page, cards.getByTestId('kifli-try'));
    await expect(cards.getByTestId('kifli-result')).toContainText('קיפלי פתר');
  }
}

const GAMES = [
  { id: 'arrayArchitects', open: 'open-arrayArchitects', solve: solveArchitect, pair: true },
  { id: 'bridgeBuilder', open: 'open-bridgeBuilder', solve: solveBridge, pair: true },
  { id: 'numberDetectives', open: 'open-numberDetectives', solve: solveDetective, pair: true },
  { id: 'kifliConsults', open: 'open-kifliConsults', solve: solveConsult, pair: false },
  { id: 'teachKifli', open: 'open-teachKifli', solve: solveTeach, pair: false },
] as const;

/** ללמד את קיפלי נפתח אחרי 3 פתרונות באותה דרך: 6 × 7 כ־5 ועוד 1 */
const TEACH_READY = `env.pairs['6_7'].strategyUses = { '6x7:5+1': 3 };`;

for (const g of GAMES) {
  test(`17: ${g.id} – open, instructions, play, pause, finish, score, best, exit and restart (keyboard only)`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(TRACK);
    await createChild(page, 'משחק');
    await patchProfile(page, TEACH_READY);
    await page.goto('./#/lab?tab=thinking');
    const xp0 = (await profile(page)).profile.totalXp;
    const baseline: number[] = await page.evaluate(() => [...(window as unknown as { __res: { intervals: Set<number> } }).__res.intervals]);

    // פתיחה והוראות
    await press(page, page.getByTestId(g.open));
    const game = page.getByTestId('minigame');
    await expect(game).toHaveAttribute('data-phase', 'intro');
    await expect(page.getByTestId('game-intro')).toContainText('ההוראה');
    await expect(page.getByText('לחצו כשאתם מוכנים להתחיל')).toBeVisible();
    await expect(page.getByTestId('pair-mode')).toHaveCount(g.pair ? 1 : 0);
    await press(page, page.getByTestId('skip-demo'));
    await expect(page.getByTestId('game-demo')).toHaveCount(0);
    await axe(page, `${g.id} intro`);
    await press(page, page.getByTestId('game-start'));
    await expect(game).toHaveAttribute('data-phase', 'play');

    // משימה 1 – לבד (10)
    await g.solve(page);
    await axe(page, `${g.id} play`);
    // השהיה וחזרה (Escape סוגר את חלון ההשהיה)
    await press(page, page.getByTestId('pause'));
    await expect(page.getByRole('dialog', { name: 'המשחק מושהה' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await press(page, page.getByTestId('next-task'));
    await expect(page.getByTestId('task-of')).toHaveText('משימה 2 מתוך 3');

    // משימה 2 – אחרי רמז (5)
    await press(page, page.getByTestId('hint'));
    await g.solve(page);
    await press(page, page.getByTestId('next-task'));

    // משימה 3 – לבד (10), או אחרי ניסיון חוזר ב״ללמד את קיפלי״ (5)
    await g.solve(page);
    await press(page, page.getByTestId('next-task'));

    // סיום, ניקוד ושיא
    await expect(game).toHaveAttribute('data-phase', 'end');
    await expect(page.getByText('כל הכבוד!')).toBeVisible();
    // לבד 10, אחרי רמז 5; בקיפלי מתייעץ הציור השגוי שנבחר בכל משימה נחשב עזרה (5), ובלימוד קיפלי – ניסיון חוזר
    const expected = g.id === 'kifliConsults' ? 15 : g.id === 'teachKifli' ? 20 : 25;
    await expect(page.getByTestId('final-score')).toContainText(`${expected} מתוך 30`);
    await expect(page.getByTestId('best')).toContainText(`${expected} מתוך 30`);
    await expect(page.getByTestId('xp-line')).toContainText('5 נקודות');
    await axe(page, `${g.id} end`);
    const after = await profile(page);
    expect(after.profile.totalXp).toBe(xp0 + 5);
    expect(after.profile.kifli.evolutionPoints).toBe(xp0 + 5);
    expect(after.profile.gameHighScores[`${g.id}:solo`]).toBe(expected);
    if (g.id === 'teachKifli') expect(after.profile.teachKifliStrategies).toEqual(['6x7:5+1']);

    // התחלה מחדש: סבב חדש, משימה 1
    await press(page, page.getByTestId('again'));
    await expect(game).toHaveAttribute('data-phase', 'play');
    await expect(page.getByTestId('task-of')).toHaveText('משימה 1 מתוך 3');

    // יציאה – ואין שאריות
    await press(page, page.getByTestId('exit'));
    await expect(page.getByTestId('lab-home')).toBeVisible();
    await page.waitForTimeout(2500);
    const res = await page.evaluate(async () => {
      const r = (window as unknown as { __res: { intervals: Set<number>; timeouts: Set<number>; raf: number; audio: number } }).__res;
      const raf0 = r.raf;
      await new Promise((ok) => window.setTimeout(ok, 600));
      return { intervals: [...r.intervals], timeouts: r.timeouts.size, rafDelta: r.raf - raf0, audio: r.audio, speaking: window.speechSynthesis.speaking || window.speechSynthesis.pending };
    });
    expect(res.intervals.filter((i) => !baseline.includes(i))).toEqual([]);
    expect(res.timeouts).toBe(0);
    expect(res.rafDelta).toBe(0);
    expect(res.audio).toBe(0);
    expect(res.speaking).toBe(false);
  });
}

test('17: pair mode on one device – roles swap after each task, no XP and no best recorded', async ({ page }) => {
  test.setTimeout(90_000);
  await createChild(page, 'זוג');
  await page.goto('./#/game?id=numberDetectives');
  const xp0 = (await profile(page)).profile.totalXp;
  await press(page, page.getByTestId('pair-mode'));
  await page.keyboard.press('Space');
  await expect(page.getByTestId('pair-mode')).toBeChecked();
  await press(page, page.getByTestId('game-start'));
  await expect(page.getByText('בונה: שחקן א׳ · מסביר: שחקן ב׳')).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await solveDetective(page);
    await press(page, page.getByTestId('next-task'));
    if (i < 2) {
      await expect(page.getByTestId('swap')).toContainText('עכשיו מחליפים תפקידים');
      await page.keyboard.press('Enter');
    }
  }
  await expect(page.getByTestId('xp-line')).toContainText('בזוג');
  const p = await profile(page);
  expect(p.profile.totalXp).toBe(xp0);
  expect(p.profile.gameHighScores['numberDetectives:solo']).toBeUndefined();
});

test('5: Teach Kifli stays locked (with an explanation) until a way was used 3 times', async ({ page }) => {
  await createChild(page, 'נעול');
  await page.goto('./#/lab?tab=thinking');
  await expect(page.getByTestId('teach-locked')).toContainText('3 פעמים');
  await page.goto('./#/teach');
  await expect(page.getByTestId('teach-unavailable')).toBeVisible();
});
