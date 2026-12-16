import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { numberToHebrewWords } from '../../src/domain/hebrew';
import { answerCurrent, createChild, patchProfile, playToEnd } from './helpers';

async function axe(page: Page, where: string) {
  await page.waitForTimeout(150);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${where}: ${v.id} – ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
}

async function passGate(page: Page) {
  const words = (await page.getByTestId('gate-words').textContent())!.replace(/[״"]/g, '').trim();
  let n = 0;
  for (let i = 100; i <= 999; i++) if (numberToHebrewWords(i) === words) n = i;
  await page.getByLabel('המספר בספרות').fill(String(n));
  await page.getByRole('button', { name: 'כניסה' }).click();
}

/** כל העולמות פתוחים; כל החגיגות כבר נחגגו (כדי שלא יקפצו באמצע הסריקה) */
const ALL_OPEN = `const p = env.profile; p.totalXp = 700; p.kifli.evolutionPoints = 700; p.kifli.stage = 5;
  p.unlockedThemes = ['default_bootcamp','sci_fi','fantasy','sports'];
  p.celebratedMilestones = ['game_starCatcher','theme_sci_fi','game_breakout','theme_fantasy','game_snake','theme_sports','game_pong','kifli_stage_2','kifli_stage_3','kifli_stage_4','kifli_stage_5','kifli_stage_6'];
  p.kifli.accessories = ['birthday_hat','wisdom_glasses','sword_badge']; p.kifli.equippedAccessories = ['wisdom_glasses']; p.kifli.stickers = ['sticker_18'];`;

/** בדיקה 18 לשלב 4: axe בכל עולם, בבהיר ובכהה – בית, קיפלי, עולמות, פתרון, סיכום, מפה והורים */
for (const world of ['default_bootcamp', 'sci_fi', 'fantasy', 'sports'] as const) {
  for (const mode of ['dark', 'light'] as const) {
    test(`18: axe in world ${world} (${mode})`, async ({ page }) => {
      await createChild(page, 'עולם');
      await patchProfile(page, `${ALL_OPEN} p.currentTheme = '${world}'; p.preferences.displayMode = '${mode}';`);
      await expect(page.locator('html')).toHaveAttribute('data-world', world);
      await expect(page.getByTestId('my-training')).toBeVisible();
      await axe(page, `${world}/${mode} home`);
      await page.getByTestId('open-kifli').click();
      await expect(page.getByTestId('kifli-stage-name')).toBeVisible();
      await axe(page, `${world}/${mode} kifli`);
      await page.getByRole('button', { name: 'חזרה הביתה' }).click();
      await page.getByRole('button', { name: 'בחירת עולם' }).click();
      await expect(page.getByTestId(`world-${world}`)).toContainText('העולם הפעיל');
      await axe(page, `${world}/${mode} worlds`);
      await page.getByRole('button', { name: 'חזרה הביתה' }).click();
      await page.getByTestId('start-recommended').click();
      await answerCurrent(page, 'keyboard');
      await expect(page.getByTestId('question-card')).toBeVisible();
      await axe(page, `${world}/${mode} session`);
      await playToEnd(page, 'keyboard');
      await axe(page, `${world}/${mode} summary`);
      await page.getByRole('button', { name: 'המפה שלי' }).click();
      await axe(page, `${world}/${mode} map`);
      await page.goto('./#/parent?next=settings');
      await axe(page, `${world}/${mode} parent gate`);
      await passGate(page);
      await expect(page.getByRole('heading', { name: 'הגדרות', exact: true })).toBeVisible();
      await axe(page, `${world}/${mode} settings`);
      await page.getByTestId('settings-parent-area').click();
      await expect(page.getByTestId('parent-area')).toBeVisible();
      await axe(page, `${world}/${mode} parent area`);
    });
  }
}

test('unlock: crossing 150 shows one celebration; "try now" switches world; it never shows twice', async ({ page }) => {
  await createChild(page, 'חגיגה');
  await patchProfile(page, `const p = env.profile; p.totalXp = 140; p.kifli.evolutionPoints = 140; p.kifli.stage = 2; p.celebratedMilestones = ['game_starCatcher','kifli_stage_2'];`);
  await page.getByTestId('start-recommended').click();
  await playToEnd(page, 'keyboard');
  const dlg = page.getByTestId('unlock-celebration');
  await expect(dlg).toBeVisible();
  await expect(dlg).toContainText('עולם חדש: מצפה החלל');
  await expect(dlg).toContainText('קיפלי גדל: קיפלי הסקרן');
  // ״להמשיך״ מקבל את המיקוד – אין מעבר אוטומטי
  await expect(page.getByRole('button', { name: 'להמשיך' })).toBeFocused();
  await axe(page, 'celebration');
  await page.getByRole('button', { name: 'לנסות עכשיו' }).click();
  await expect(page.getByTestId('my-training')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-world', 'sci_fi');
  await page.goBack();
  await expect(page.getByTestId('summary-sentence')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('summary-sentence')).toBeVisible();
  await expect(dlg).toHaveCount(0);
});

test('calm mode: no floating, no light orbs; celebration is a still picture with no skip', async ({ page }) => {
  await createChild(page, 'רגוע');
  await patchProfile(page, `const p = env.profile; p.totalXp = 140; p.kifli.evolutionPoints = 140; p.kifli.stage = 2; p.celebratedMilestones = ['game_starCatcher','kifli_stage_2']; p.preferences.calm = true;`);
  await expect(page.locator('html')).toHaveClass(/calm/);
  const anim = await page.locator('.float-slow').first().evaluate((el) => getComputedStyle(el).animationName);
  expect(anim).toBe('none');
  await expect(page.locator('.world-backdrop .orb')).toHaveCount(2);
  expect(await page.locator('.world-backdrop .orb').first().evaluate((el) => getComputedStyle(el).display)).toBe('none');
  await page.getByTestId('start-recommended').click();
  await playToEnd(page, 'keyboard');
  await expect(page.getByTestId('unlock-celebration')).toBeVisible();
  await expect(page.getByRole('button', { name: 'דילוג' })).toHaveCount(0);
  await page.getByRole('button', { name: 'להמשיך' }).click();
  await expect(page.getByTestId('unlock-celebration')).toHaveCount(0);
});

test('wardrobe: wear, swap hats, take off; world switch persists after reload', async ({ page }) => {
  await createChild(page, 'ארון');
  await patchProfile(page, ALL_OPEN);
  await page.getByTestId('open-kifli').click();
  const hat = page.getByTestId('accessory-birthday_hat');
  await hat.getByRole('button', { name: 'ללבוש' }).click();
  await expect(hat.getByRole('button', { name: 'להוריד' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('accessory-gold_crown')).toContainText('עוד לא התקבל');
  await hat.getByRole('button', { name: 'להוריד' }).click();
  await expect(hat.getByRole('button', { name: 'ללבוש' })).toBeVisible();
  await page.getByRole('button', { name: 'חזרה הביתה' }).click();
  await page.getByRole('button', { name: 'בחירת עולם' }).click();
  await page.getByRole('button', { name: 'לעבור לעולם הזה: אצטדיון השיאים' }).click();
  await expect(page.getByTestId('world-sports')).toContainText('העולם הפעיל');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-world', 'sports');
  // עולם נעול אינו ניתן לבחירה
  await patchProfile(page, `env.profile.totalXp = 10; env.profile.unlockedThemes = ['default_bootcamp']; env.profile.currentTheme = 'default_bootcamp';`);
  await expect(page.getByTestId('world-sci_fi')).toContainText('עוד 140 נקודות לפתיחה');
  await expect(page.getByTestId('world-sci_fi').getByRole('button')).toHaveCount(0);
});
