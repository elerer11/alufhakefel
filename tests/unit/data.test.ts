/** בדיקה 14: מיגרציה, פרופילים, ייבוא וייצוא, מחיקה. */
import { describe, expect, it } from 'vitest';
import { createFixedClock } from '../../src/domain/clock';
import { BACKUP_BEFORE_MIGRATION_KEY, LEGACY_STORE_V2_KEY, profileStorageKey, STORE_KEY } from '../../src/data/defaults';
import { exportProfile, parseBackup } from '../../src/data/backup';
import { createProfileRepository } from '../../src/data/profileRepository';
import { createMemoryStorage, StorageWriteError, type KeyValueStorage } from '../../src/data/storageAdapter';
import { findLegacyFluent } from '../../src/data/migrations';

const clock = () => createFixedClock(new Date('2026-03-10T10:00:00+02:00'));
const repoWith = (s: KeyValueStorage) => createProfileRepository(s, clock(), { persistent: true, win: undefined });

function v2Store() {
  return {
    profiles: {
      kid1: {
        schemaVersion: 2,
        revision: 7,
        profile: {
          profileId: 'kid1',
          nickname: 'נועה',
          avatar: '🦊',
          totalXp: 340,
          currentTheme: 'fantasy',
          unlockedThemes: ['default_bootcamp', 'sci_fi', 'fantasy'],
          celebratedMilestones: ['xp_50', 'xp_150', 'xp_300'],
          achievements: [{ id: 'first_training', title: 'אימון ראשון', icon: '⭐', unlockedAt: 1700000000000 }],
          gameHighScores: { 'snake:120': 90 },
          breakGamesPlayed: 6,
          favoriteColor: 'כחול',
          kifli: { evolutionPoints: 340, stage: 4, accessories: ['birthday_hat'], equippedAccessories: ['birthday_hat'], earnedMilestoneIds: ['b3'], lastBirthdayDate: '2026-03-01' },
        },
        pairs: {
          '7_8': { masteryState: 'independent', reviewStep: 2, nextReviewLocalDate: '2026-03-12', observations: [] },
          '2_3': { masteryState: 'stable', reviewStep: 4 },
        },
      },
    },
    activeProfileId: 'kid1',
  };
}

describe('migration from aluf_hakefel_store_v2', () => {
  it('keeps every field, fills new defaults, resets the old break counter and writes a backup', () => {
    const s = createMemoryStorage({ [LEGACY_STORE_V2_KEY]: JSON.stringify(v2Store()) });
    const repo = repoWith(s);
    const { migration } = repo.init();
    expect(migration.migratedFromV2).toBe(1);
    expect(migration.backupWritten).toBe(true);
    const backup = JSON.parse(s.getItem(BACKUP_BEFORE_MIGRATION_KEY)!);
    expect(backup.keys[LEGACY_STORE_V2_KEY]).toBe(JSON.stringify(v2Store()));
    const env = repo.load('kid1')!;
    expect(env.schemaVersion).toBe(3);
    expect(env.profile.nickname).toBe('נועה');
    expect(env.profile.avatar).toBe('🦊');
    expect(env.profile.totalXp).toBe(340);
    expect(env.profile.currentTheme).toBe('fantasy');
    expect(env.profile.unlockedThemes).toEqual(['default_bootcamp', 'sci_fi', 'fantasy']);
    expect(env.profile.celebratedMilestones).toEqual(['xp_50', 'xp_150', 'xp_300']);
    expect(env.profile.achievements).toHaveLength(1);
    expect(env.profile.gameHighScores['snake:120']).toBe(90);
    expect(env.profile.kifli.stage).toBe(4);
    expect(env.profile.kifli.accessories).toEqual(['birthday_hat']);
    expect(env.profile.motorBaselineMs).toEqual({ numpad: null, keyboard: null });
    expect(env.profile.legacy?.breakGamesPlayed).toBe(0);
    expect(env.profile.legacy?.v2_breakGamesPlayed).toBe(6);
    expect((env.profile.legacy?.extra as Record<string, unknown>).favoriteColor).toBe('כחול');
    expect(env.pairs['7_8']!.masteryState).toBe('independent');
    expect(env.pairs['7_8']!.nextReviewLocalDate).toBe('2026-03-12');
    expect(env.pairs['2_3']!.masteryState).toBe('stable');
    expect(Object.values(env.pairs).every((p) => p.divisionState === 'unseen')).toBe(true);
    expect(Object.keys(env.pairs)).toHaveLength(55);
    expect(repo.getIndex().activeProfileId).toBe('kid1');
  });

  it('runs only once and never overwrites the existing v3 store', () => {
    const s = createMemoryStorage({ [LEGACY_STORE_V2_KEY]: JSON.stringify(v2Store()) });
    repoWith(s).init();
    const repo2 = repoWith(s);
    repo2.update('kid1', (e) => void (e.profile.totalXp = 999));
    const again = repoWith(s).init();
    expect(again.migration.migratedFromV2).toBe(0);
    expect(repoWith(s).load('kid1')!.profile.totalXp).toBe(999);
  });

  it('starts fresh with no error when there is no old data', () => {
    const s = createMemoryStorage();
    const { issues, migration } = repoWith(s).init();
    expect(issues).toEqual([]);
    expect(migration.migratedFromV2).toBe(0);
    expect(migration.importedLegacyProfile).toBe(false);
    expect(s.getItem(BACKUP_BEFORE_MIGRATION_KEY)).toBeNull();
  });

  it('does not migrate when the backup cannot be written', () => {
    const base = createMemoryStorage({ [LEGACY_STORE_V2_KEY]: JSON.stringify(v2Store()) });
    const failing: KeyValueStorage = { ...base, setItem: () => { throw new StorageWriteError('quota'); } };
    const { migration } = repoWith(failing).init();
    expect(migration.migratedFromV2).toBe(0);
    expect(migration.warnings.join()).toMatch(/quota/);
    expect(base.getItem(LEGACY_STORE_V2_KEY)).not.toBeNull();
  });
});

describe('migration from the old product keys', () => {
  const oldKeys = () => ({
    multiplication_master_profile: JSON.stringify({
      name: 'יואב',
      avatar: '🐯',
      totalXp: 180,
      currentTheme: 'sci_fi',
      unlockedThemes: ['default_bootcamp', 'sci_fi'],
      achievements: [{ id: 'streak_3', title: '3 ימים רצופים!', icon: '🔥', unlockedAt: 1700000000000 }],
      facts: { '7x8': { is_fluent: true }, '3x4': { is_fluent: false }, '9×6': { is_fluent: true } },
    }),
    multiplication_master_logs: JSON.stringify([{ a: 2, b: 5, is_fluent: true, answer: 10 }, { a: 4, b: 4, answer: 15 }]),
    hasSeen50PointsUnlock: 'true',
    snake_high_score: '140',
    raceway_mute: 'true',
  });

  it('creates an imported profile, keeps xp/themes/scores/mute/achievements and marks legacy fluent pairs without inventing attempts', () => {
    const s = createMemoryStorage(oldKeys());
    const repo = repoWith(s);
    const { migration } = repo.init();
    expect(migration.importedLegacyProfile).toBe(true);
    const [summary] = repo.listProfiles();
    const env = repo.load(summary!.profileId)!;
    expect(env.profile.nickname).toBe('יואב');
    expect(env.profile.avatar).toBe('🐯');
    expect(env.profile.totalXp).toBe(180);
    expect(env.profile.currentTheme).toBe('sci_fi');
    expect(env.profile.unlockedThemes).toEqual(['default_bootcamp', 'sci_fi']);
    expect(env.profile.achievements.map((a) => a.id)).toEqual(['streak_3']);
    expect(env.profile.gameHighScores['snake:legacy']).toBe(140);
    expect(env.profile.celebratedMilestones).toContain('xp_50');
    expect(env.profile.preferences.effects).toBe(false);
    expect(env.pairs['7_8']!.legacyVerifiedPending).toBe(true);
    expect(env.pairs['6_9']!.legacyVerifiedPending).toBe(true);
    expect(env.pairs['2_5']!.legacyVerifiedPending).toBe(true);
    expect(env.pairs['3_4']!.legacyVerifiedPending).toBe(false);
    expect(env.pairs['7_8']!.masteryState).toBe('unseen');
    expect(Object.values(env.pairs).every((p) => p.observations.length === 0)).toBe(true);
    // המקור לא נמחק
    expect(s.getItem('multiplication_master_profile')).not.toBeNull();
    expect(JSON.parse(s.getItem(BACKUP_BEFORE_MIGRATION_KEY)!).keys.snake_high_score).toBe('140');
  });

  it('imports v2 and old keys together without overwriting the v2 profile', () => {
    const s = createMemoryStorage({ [LEGACY_STORE_V2_KEY]: JSON.stringify(v2Store()), ...oldKeys() });
    const repo = repoWith(s);
    repo.init();
    const list = repo.listProfiles();
    expect(list.map((p) => p.nickname).sort()).toEqual(['יואב', 'נועה'].sort());
    expect(repo.load('kid1')!.profile.totalXp).toBe(340);
    expect(repo.getIndex().activeProfileId).toBe('kid1');
  });

  it('finds fluent markers in several shapes', () => {
    expect([...findLegacyFluent({ '10_10': true, x: [{ key: '1x2', isFluent: true }] })].sort()).toEqual(['10_10', '1_2']);
  });
});

describe('profiles, import/export and deletion', () => {
  it('supports two profiles with the same nickname on one device', () => {
    const repo = repoWith(createMemoryStorage());
    repo.init();
    const a = repo.create({ nickname: 'דני' });
    const b = repo.create({ nickname: 'דני' });
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.envelope.profile.profileId).not.toBe(b.envelope.profile.profileId);
    repo.update(a.envelope.profile.profileId, (e) => void (e.profile.totalXp = 50));
    expect(repo.load(b.envelope.profile.profileId)!.profile.totalXp).toBe(0);
    expect(repo.listProfiles()).toHaveLength(2);
  });

  it('rejects nicknames outside 1–20 characters after trim', () => {
    const repo = repoWith(createMemoryStorage());
    repo.init();
    expect(repo.create({ nickname: '   ' }).ok).toBe(false);
    expect(repo.create({ nickname: 'א'.repeat(21) }).ok).toBe(false);
    expect(repo.create({ nickname: '  ' + 'א'.repeat(20) + '  ' }).ok).toBe(true);
  });

  it('rejects a corrupt import without touching existing data', () => {
    const s = createMemoryStorage();
    const repo = repoWith(s);
    repo.init();
    const a = repo.create({ nickname: 'מאיה' });
    if (!a.ok) throw new Error();
    const before = JSON.stringify(Object.fromEntries(s.keys().map((k) => [k, s.getItem(k)])));
    const now = Date.now();
    expect(parseBackup('{not json', { now })).toMatchObject({ ok: false, error: 'not_json' });
    expect(parseBackup(JSON.stringify({ hello: 1 }), { now })).toMatchObject({ ok: false, error: 'wrong_format' });
    const good = JSON.parse(exportProfile(a.envelope, now).json);
    expect(parseBackup(JSON.stringify({ ...good, schemaVersion: 99 }), { now })).toMatchObject({ ok: false, error: 'unsupported_version' });
    const bad = structuredClone(good);
    bad.envelope.profile.totalXp = -5;
    bad.envelope.pairs['7_8'].masteryState = 'genius';
    const r = parseBackup(JSON.stringify(bad), { now });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.details.length).toBeGreaterThanOrEqual(2);
    expect(parseBackup('x'.repeat(2_000_001), { now })).toMatchObject({ ok: false, error: 'too_large' });
    const html = structuredClone(good);
    html.envelope.profile.nickname = '<img src=x onerror=alert(1)>'.slice(0, 20);
    const rh = parseBackup(JSON.stringify(html), { now });
    // מותר כטקסט (React מציג כטקסט בטוח), אבל לעולם לא כ־HTML – אין כאן המרה
    if (rh.ok) expect(rh.envelope.profile.nickname).toBe('<img src=x onerror=a');
    const after = JSON.stringify(Object.fromEntries(s.keys().map((k) => [k, s.getItem(k)])));
    expect(after).toBe(before);
  });

  it('exports and re-imports as a separate copy', () => {
    const repo = repoWith(createMemoryStorage());
    repo.init();
    const a = repo.create({ nickname: 'עומר', avatar: '🐼' });
    if (!a.ok) throw new Error();
    const id = a.envelope.profile.profileId;
    repo.update(id, (e) => {
      e.profile.totalXp = 120;
      e.pairs['3_4']!.masteryState = 'stable';
    });
    const { json, fileName } = exportProfile(repo.load(id)!, Date.now());
    expect(fileName).not.toContain('עומר');
    const r = parseBackup(json, { now: Date.now() });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.preview).toMatchObject({ nickname: 'עומר', avatar: '🐼', totalXp: 120, stableCount: 1 });
    expect(r.envelope.profile.profileId).not.toBe(id);
    expect(repo.put(r.envelope).ok).toBe(true);
    expect(repo.listProfiles()).toHaveLength(2);
    repo.update(r.envelope.profile.profileId, (e) => void (e.profile.totalXp = 5));
    expect(repo.load(id)!.profile.totalXp).toBe(120);
  });

  it('deleting one profile does not affect another', () => {
    const s = createMemoryStorage();
    const repo = repoWith(s);
    repo.init();
    const a = repo.create({ nickname: 'א' });
    const b = repo.create({ nickname: 'ב' });
    if (!a.ok || !b.ok) throw new Error();
    repo.update(b.envelope.profile.profileId, (e) => void (e.profile.totalXp = 77));
    repo.remove(a.envelope.profile.profileId);
    expect(repo.load(a.envelope.profile.profileId)).toBeNull();
    expect(s.getItem(profileStorageKey(a.envelope.profile.profileId))).toBeNull();
    expect(repo.load(b.envelope.profile.profileId)!.profile.totalXp).toBe(77);
    expect(repo.getIndex().profileIds).toEqual([b.envelope.profile.profileId]);
  });
});

describe('storage reliability', () => {
  it('reports a real failure (not silent) when storage is full', () => {
    const base = createMemoryStorage();
    const repo = repoWith(base);
    repo.init();
    const a = repo.create({ nickname: 'ליה' });
    if (!a.ok) throw new Error();
    const full: KeyValueStorage = { ...base, setItem: () => { throw new StorageWriteError('quota'); } };
    const repoFull = repoWith(full);
    const r = repoFull.update(a.envelope.profile.profileId, (e) => void (e.profile.totalXp = 10));
    expect(r).toEqual({ ok: false, reason: 'quota' });
    expect(repo.load(a.envelope.profile.profileId)!.profile.totalXp).toBe(0);
  });

  it('keeps corrupt JSON (quarantine copy) and reports it instead of deleting', () => {
    const s = createMemoryStorage({ [STORE_KEY]: JSON.stringify({ schemaVersion: 3, profileIds: ['x'], activeProfileId: 'x' }), [profileStorageKey('x')]: '{broken' });
    const repo = repoWith(s);
    const { issues } = repo.init();
    expect(repo.load('x')).toBeNull();
    const after = repo.init().issues;
    expect([...issues, ...after].some((i) => i.kind === 'corrupt_profile')).toBe(true);
    expect(s.getItem(profileStorageKey('x'))).toBe('{broken');
    expect(s.keys().some((k) => k.startsWith('aluf_hakefel_corrupt:'))).toBe(true);
  });

  it('rebuilds a corrupt index from profile records', () => {
    const s = createMemoryStorage();
    const repo = repoWith(s);
    repo.init();
    const a = repo.create({ nickname: 'תמר' });
    if (!a.ok) throw new Error();
    s.setItem(STORE_KEY, 'garbage');
    const repo2 = repoWith(s);
    expect(repo2.getIndex().profileIds).toEqual([a.envelope.profile.profileId]);
  });

  it('merges updates from two tabs instead of overwriting (read-latest-then-write)', () => {
    const s = createMemoryStorage();
    const tab1 = repoWith(s);
    tab1.init();
    const a = tab1.create({ nickname: 'גיל' });
    if (!a.ok) throw new Error();
    const tab2 = repoWith(s);
    const id = a.envelope.profile.profileId;
    tab1.update(id, (e) => void (e.profile.totalXp += 10));
    tab2.update(id, (e) => void (e.profile.preferences.niqqud = true));
    const env = tab1.load(id)!;
    expect(env.profile.totalXp).toBe(10);
    expect(env.profile.preferences.niqqud).toBe(true);
    expect(env.revision).toBe(3);
  });

  it('deduplicates repeated events by id', () => {
    const repo = repoWith(createMemoryStorage());
    repo.init();
    const a = repo.create({ nickname: 'רון' });
    if (!a.ok) throw new Error();
    const id = a.envelope.profile.profileId;
    for (let i = 0; i < 3; i++) repo.update(id, (e) => void (e.profile.totalXp += 10), { eventId: 's1:q1:answer' });
    expect(repo.load(id)!.profile.totalXp).toBe(10);
  });

  it('session lock: a second tab is refused while the first is alive, and allowed when stale', () => {
    const s = createMemoryStorage();
    const c = createFixedClock(1_000_000);
    const repo = createProfileRepository(s, c, { persistent: true, win: undefined });
    expect(repo.acquireSessionLock('p1', 'tabA')).toEqual({ ok: true });
    expect(repo.acquireSessionLock('p1', 'tabB')).toEqual({ ok: false, heldBy: 'tabA' });
    c.advance(16_000);
    expect(repo.acquireSessionLock('p1', 'tabB')).toEqual({ ok: true });
    repo.releaseSessionLock('p1', 'tabA'); // לא הבעלים – לא משחרר
    expect(repo.acquireSessionLock('p1', 'tabA')).toEqual({ ok: false, heldBy: 'tabB' });
  });
});
