/** שלב 4: קיפלי, אביזרים, עולמות וחגיגות */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { createDefaultProfile } from '../../src/data/defaults';
import { groupCelebrations, resolveLook, stickerDay, stickerShape, themeRemaining, unequipAccessory, worldMeter } from '../../src/domain/kifli';
import { addXp, equipAccessory } from '../../src/domain/scoring';
import { Kifli, type KifliPose } from '../../src/ui/Kifli';
import type { KifliStage } from '../../src/domain/types';

const ids = (xs: ReturnType<typeof resolveLook>) => xs.map((x) => x.id).sort();

describe('stage 4: Kifli look', () => {
  it('the world accessory is worn only where the child chose nothing', () => {
    expect(ids(resolveLook([], 'default_bootcamp'))).toEqual(['bootcamp_headband']);
    // כובע שנבחר קודם לסרט הראש של העולם
    expect(ids(resolveLook(['birthday_hat'], 'default_bootcamp'))).toEqual(['birthday_hat']);
    // משקפיים מחליפים את המשקף, האנטנה נשארת (מקום אחר)
    expect(ids(resolveLook(['wisdom_glasses'], 'sci_fi'))).toEqual(['scifi_antenna', 'wisdom_glasses']);
    expect(ids(resolveLook(['gold_crown', 'wisdom_glasses'], 'sci_fi'))).toEqual(['gold_crown', 'wisdom_glasses']);
    expect(ids(resolveLook(['magic_wings', 'sword_badge'], 'fantasy'))).toEqual(['magic_wings', 'sword_badge', 'wizard_hat']);
    // נתונים פגומים עם שני כובעים – מוצג רק אחד
    expect(resolveLook(['birthday_hat', 'gold_crown'], 'sports').filter((x) => x.slot === 'head')).toHaveLength(1);
  });

  it('wearing and taking off keep one hat and never remove a received accessory from the collection', () => {
    expect(equipAccessory(['gold_crown'], 'birthday_hat')).toEqual(['birthday_hat']);
    expect(unequipAccessory(['birthday_hat', 'wisdom_glasses'], 'birthday_hat')).toEqual(['wisdom_glasses']);
  });

  it('6 stages × 4 poses render distinct drawings, with no text inside Kifli', () => {
    const seen = new Set<string>();
    for (const stage of [1, 2, 3, 4, 5, 6] as KifliStage[]) {
      for (const pose of ['curious', 'thinking', 'pointing', 'happy'] as KifliPose[]) {
        const svg = renderToStaticMarkup(createElement(Kifli, { stage, pose }));
        expect(svg).not.toMatch(/<text/);
        expect(svg).toContain(`data-stage="${stage}"`);
        seen.add(svg);
      }
    }
    expect(seen.size).toBe(24);
  });

  it('stickers keep a fixed look per award day', () => {
    expect(stickerDay('sticker_21')).toBe(21);
    expect(stickerShape('sticker_21', 8)).toBe(stickerShape('sticker_21', 8));
    expect(stickerShape('sticker_18', 8)).not.toBe(stickerShape('sticker_21', 8));
  });
});

describe('stage 4: worlds', () => {
  it('meter is the real share of stable pairs; remaining points to each world', () => {
    expect(worldMeter(0, 55)).toBe(0);
    expect(worldMeter(11, 55)).toBe(20);
    expect(worldMeter(55, 55)).toBe(100);
    expect(themeRemaining('default_bootcamp', 0)).toBe(0);
    expect(themeRemaining('sci_fi', 140)).toBe(10);
    expect(themeRemaining('sports', 700)).toBe(0);
  });

  it('one celebration groups everything unlocked together; the hatch is shown once per profile', () => {
    const p = createDefaultProfile({ profileId: 'p', nickname: 'טל', now: 0 });
    const first = groupCelebrations(addXp(p, 50).celebrations);
    expect(first).toEqual({ worlds: [], games: ['starCatcher'], kifliStage: 2, hatch: true });
    const second = groupCelebrations(addXp(p, 110).celebrations);
    expect(second.worlds).toEqual(['sci_fi']);
    expect(second.games).toEqual(['breakout']);
    expect(second.kifliStage).toBe(3);
    expect(second.hatch).toBe(false);
    // 500 נקודות בבת אחת, מעבר ל־300 ול־600: חגיגה אחת עם שני עולמות, ושלב קיפלי הגבוה בלבד
    const big = groupCelebrations(addXp(p, 500).celebrations);
    expect(big.worlds).toEqual(['fantasy', 'sports']);
    expect(big.kifliStage).toBe(5);
    expect(groupCelebrations(addXp(p, 10).celebrations)).toEqual({ worlds: [], games: [], kifliStage: null, hatch: false });
  });
});
