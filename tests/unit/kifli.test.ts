import { describe, expect, it } from 'vitest';
import { createDefaultProfile } from '../../src/data/defaults';
import { countPracticeDay, hasThreeDayStreak } from '../../src/domain/achievements';
import { createRng } from '../../src/domain/rng';
import { equipAccessory, kifliProgress } from '../../src/domain/scoring';

describe('Kifli birthdays, accessories and streak', () => {
  it('every 3 cumulative (non-consecutive) practice days gives a missing accessory, then stickers; a day counts once', () => {
    const p = createDefaultProfile({ profileId: 'x', nickname: 'א', now: 0 });
    const rng = createRng(3);
    const days = Array.from({ length: 21 }, (_, i) => `2026-01-${String(1 + i * 2).padStart(2, '0')}`).filter((d) => d <= '2026-01-31');
    const more = ['2026-02-02', '2026-02-04', '2026-02-06', '2026-02-08', '2026-02-10', '2026-02-12'];
    const gifts = [...days, ...more].map((d) => {
      expect(countPracticeDay(p, d, rng).counted).toBe(true);
      expect(countPracticeDay(p, d, rng).counted).toBe(false);
      return countPracticeDay(p, d, rng).gift;
    });
    void gifts;
    expect(p.cumulativePracticeDays).toBe(22);
    expect(new Set(p.kifli.accessories).size).toBe(5);
    expect(p.kifli.stickers.length).toBe(2); // ימים 18, 21
    expect(new Set(p.kifli.earnedMilestoneIds).size).toBe(7);
  });
  it('no two hats at once; last stage has no fake next threshold', () => {
    expect(equipAccessory(['birthday_hat', 'wisdom_glasses'], 'gold_crown')).toEqual(['wisdom_glasses', 'gold_crown']);
    expect(kifliProgress(1500)).toEqual({ stage: 6, next: null, remaining: null, percent: 100 });
    expect(kifliProgress(100)).toMatchObject({ stage: 2, next: 150, remaining: 50, percent: 50 });
  });
  it('streak_3 needs three consecutive local days', () => {
    expect(hasThreeDayStreak(['2026-01-01', '2026-01-03', '2026-01-04'])).toBe(false);
    expect(hasThreeDayStreak(['2026-01-01', '2026-01-03', '2026-01-04', '2026-01-05'])).toBe(true);
  });
});
