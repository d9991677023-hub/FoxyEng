import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  exportDatabaseBackup,
  importDatabaseBackup,
  shouldRemindBackup,
} from '../src/core/db/backup';
import { db, saveAppSettings, type DailyStatEntry, type ReviewLogEntry } from '../src/core/db/database';
import { createNewStoredCard, reviewStoredCard } from '../src/core/fsrs/scheduler';

async function clearAllTables(): Promise<void> {
  await db.transaction('rw', db.cards, db.reviewLogs, db.settings, db.dailyStats, async () => {
    await db.cards.clear();
    await db.reviewLogs.clear();
    await db.settings.clear();
    await db.dailyStats.clear();
  });
}

async function seedRealisticDatabase(baseDate: Date) {
  const card1 = reviewStoredCard(
    createNewStoredCard('grammar', 'past-simple-vs-present-perfect', baseDate),
    'good',
    baseDate
  ).card;
  const card2 = reviewStoredCard(
    createNewStoredCard('lexeme', 'fly', baseDate),
    'again',
    baseDate
  ).card;

  const reviewLogs: ReviewLogEntry[] = [
    {
      cardId: card1.id,
      entityType: 'grammar',
      entityId: 'past-simple-vs-present-perfect',
      drillId: 'd-cloze-01',
      isCorrect: true,
      usedHint: false,
      isRetry: false,
      rating: 3,
      reviewedAt: '2026-12-24T10:15:00.000Z',
    },
    {
      cardId: card2.id,
      entityType: 'lexeme',
      entityId: 'fly',
      drillId: 'ff-cloze-03',
      isCorrect: false,
      usedHint: true,
      isRetry: false,
      rating: 1,
      reviewedAt: '2026-12-25T08:00:00.000Z',
    },
  ];

  const dailyStats: DailyStatEntry[] = [
    {
      date: '2026-12-24',
      completedDrills: 10,
      correctDrills: 8,
      mistakes: 2,
      sessionsCompleted: 1,
    },
    {
      date: '2026-12-25',
      completedDrills: 5,
      correctDrills: 4,
      mistakes: 1,
      sessionsCompleted: 0,
    },
  ];

  await db.cards.bulkPut([card1, card2]);
  await db.reviewLogs.bulkAdd(reviewLogs);
  await db.dailyStats.bulkPut(dailyStats);
  await saveAppSettings({
    theme: 'dark',
    dailyGoal: 15,
    lastBackupAt: '2026-12-20T12:00:00.000Z',
    activePackIds: ['core-tenses-a2', 'future-forms-a2-b1'],
  });
}

describe('backup export/import round-trip & safety', () => {
  beforeEach(async () => {
    await clearAllTables();
  });

  it('performs lossless export -> wipe -> import round-trip across all 4 Dexie tables', async () => {
    const baseDate = new Date('2026-12-24T10:00:00.000Z');
    await seedRealisticDatabase(baseDate);

    const exportTime = new Date('2026-12-25T09:30:00.000Z');
    const { json } = await exportDatabaseBackup(exportTime);

    // Snapshot immediately after export (includes updated lastBackupAt)
    const beforeWipe = {
      cards: (await db.cards.toArray()).sort((a, b) => a.id.localeCompare(b.id)),
      reviewLogs: (await db.reviewLogs.toArray()).sort((a, b) => (a.id ?? 0) - (b.id ?? 0)),
      dailyStats: (await db.dailyStats.toArray()).sort((a, b) => a.date.localeCompare(b.date)),
      settings: (await db.settings.toArray()).sort((a, b) => a.key.localeCompare(b.key)),
    };

    expect(beforeWipe.cards.length).toBe(2);
    expect(beforeWipe.reviewLogs.length).toBe(2);
    expect(beforeWipe.dailyStats.length).toBe(2);
    expect(beforeWipe.settings.find((s) => s.key === 'lastBackupAt')?.value).toBe(
      exportTime.toISOString()
    );

    // Wipe entire database
    await clearAllTables();
    expect(await db.cards.count()).toBe(0);
    expect(await db.reviewLogs.count()).toBe(0);
    expect(await db.dailyStats.count()).toBe(0);
    expect(await db.settings.count()).toBe(0);

    // Import back
    const summary = await importDatabaseBackup(json);
    expect(summary.cardsCount).toBe(2);
    expect(summary.reviewLogsCount).toBe(2);
    expect(summary.dailyStatsCount).toBe(2);
    expect(summary.exportedAt).toBe(exportTime.toISOString());

    const afterImport = {
      cards: (await db.cards.toArray()).sort((a, b) => a.id.localeCompare(b.id)),
      reviewLogs: (await db.reviewLogs.toArray()).sort((a, b) => (a.id ?? 0) - (b.id ?? 0)),
      dailyStats: (await db.dailyStats.toArray()).sort((a, b) => a.date.localeCompare(b.date)),
      settings: (await db.settings.toArray()).sort((a, b) => a.key.localeCompare(b.key)),
    };

    expect(afterImport).toEqual(beforeWipe);
  });

  it('rejects corrupted JSON and foreign schemas without erasing existing data', async () => {
    await seedRealisticDatabase(new Date('2026-12-24T10:00:00.000Z'));

    const snapshotCards = await db.cards.toArray();
    const snapshotLogs = await db.reviewLogs.toArray();
    const snapshotStats = await db.dailyStats.toArray();
    const snapshotSettings = await db.settings.toArray();

    await expect(importDatabaseBackup('{not-valid-json')).rejects.toThrow(/JSON/);
    await expect(
      importDatabaseBackup(JSON.stringify({ app: 'OtherApp', version: 99 }))
    ).rejects.toThrow(/Неверный формат/);
    await expect(
      importDatabaseBackup(
        JSON.stringify({
          app: 'FoxyEng',
          schemaVersion: 1,
          exportedAt: '2026-12-25T00:00:00.000Z',
          tables: { cards: [{ broken: true }], reviewLogs: [], settings: [], dailyStats: [] },
        })
      )
    ).rejects.toThrow(/Неверный формат/);

    expect(await db.cards.toArray()).toEqual(snapshotCards);
    expect(await db.reviewLogs.toArray()).toEqual(snapshotLogs);
    expect(await db.dailyStats.toArray()).toEqual(snapshotStats);
    expect(await db.settings.toArray()).toEqual(snapshotSettings);
  });

  it('computes 7-day backup reminder status correctly', () => {
    const now = new Date('2026-12-25T12:00:00.000Z');

    expect(shouldRemindBackup({ lastBackupAt: null, hasProgress: false, now })).toEqual({
      shouldRemind: false,
      reason: 'no_progress',
      daysSinceBackup: null,
    });

    expect(shouldRemindBackup({ lastBackupAt: null, hasProgress: true, now })).toEqual({
      shouldRemind: true,
      reason: 'never',
      daysSinceBackup: null,
    });

    expect(
      shouldRemindBackup({
        lastBackupAt: '2026-12-22T12:00:00.000Z',
        hasProgress: true,
        now,
      })
    ).toEqual({
      shouldRemind: false,
      reason: 'ok',
      daysSinceBackup: 3,
    });

    expect(
      shouldRemindBackup({
        lastBackupAt: '2026-12-10T12:00:00.000Z',
        hasProgress: true,
        now,
      })
    ).toEqual({
      shouldRemind: true,
      reason: 'stale',
      daysSinceBackup: 15,
    });
  });
});
