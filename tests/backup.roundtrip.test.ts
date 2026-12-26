import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  exportDatabaseBackup,
  importDatabaseBackup,
  shouldRemindBackup,
} from '../src/core/db/backup';
import {
  db,
  getAppSettings,
  saveAppSettings,
  type DailyStatEntry,
  type ReviewLogEntry,
  type WritingEntry,
} from '../src/core/db/database';
import { createNewStoredCard, reviewStoredCard } from '../src/core/fsrs/scheduler';

async function clearAllTables(): Promise<void> {
  await db.transaction(
    'rw',
    db.cards,
    db.reviewLogs,
    db.settings,
    db.dailyStats,
    db.writingEntries,
    async () => {
      await db.cards.clear();
      await db.reviewLogs.clear();
      await db.settings.clear();
      await db.dailyStats.clear();
      await db.writingEntries.clear();
    }
  );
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

  const writingEntries: WritingEntry[] = [
    {
      id: 'we-1',
      createdAt: '2026-12-25T08:30:00.000Z',
      promptId: 'wp-ps-pp-week',
      grammarNodeId: 'past-simple-vs-present-perfect',
      userText: 'I have already finished my report. Yesterday I saw Mark.',
      selfCheckPassed: true,
      aiFeedback: {
        correctedText: 'I have already finished my report. Yesterday I saw Mark.',
        naturalAlternative: 'I have already wrapped up my report. Yesterday I met Mark.',
        grammarScore: 98,
        targetGrammarUsed: true,
        errors: [],
        summaryRu: 'Отличный контраст времён!',
      },
    },
  ];

  await db.cards.bulkPut([card1, card2]);
  await db.reviewLogs.bulkAdd(reviewLogs);
  await db.dailyStats.bulkPut(dailyStats);
  await db.writingEntries.bulkPut(writingEntries);
  await saveAppSettings({
    theme: 'dark',
    dailyGoal: 15,
    lastBackupAt: '2026-12-20T12:00:00.000Z',
    activePackIds: ['core-tenses-a2', 'future-forms-a2-b1'],
    notifications: {
      pushEnabled: true,
      pushClientId: 'device-local-uuid-must-not-export',
      pushPromptDismissed: true,
      botNotificationsEnabled: false,
      nagLevel: 'drama',
      reminderTime: '20:15',
      quietHoursStart: '23:30',
      quietHoursEnd: '08:00',
    },
    llm: {
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      apiKey: 'sk-super-secret-must-not-export',
    },
  });
}

describe('backup export/import round-trip, v1 compatibility, and API-key privacy', () => {
  beforeEach(async () => {
    await clearAllTables();
  });

  it('performs lossless round-trip across all 5 tables while stripping API keys and pushClientId from JSON export', async () => {
    const baseDate = new Date('2026-12-24T10:00:00.000Z');
    await seedRealisticDatabase(baseDate);

    const exportTime = new Date('2026-12-25T09:30:00.000Z');
    const { json, data } = await exportDatabaseBackup(exportTime);

    // SECURITY: API key and device-local pushClientId MUST never appear in exported backup JSON
    expect(json).not.toContain('sk-super-secret-must-not-export');
    expect(json).not.toContain('device-local-uuid-must-not-export');
    expect(data.tables.settings.some((s) => s.key === 'llmApiKey')).toBe(false);
    expect(data.tables.settings.some((s) => s.key === 'pushClientId')).toBe(false);
    // User notification preferences ARE exported
    expect(data.tables.settings.find((s) => s.key === 'nagLevel')?.value).toBe('drama');
    expect(data.tables.settings.find((s) => s.key === 'reminderTime')?.value).toBe('20:15');
    expect(
      data.tables.settings.find((s) => s.key === 'botNotificationsEnabled')?.value
    ).toBe('false');
    expect(data.tables.writingEntries.length).toBe(1);

    const beforeWipe = {
      cards: (await db.cards.toArray()).sort((a, b) => a.id.localeCompare(b.id)),
      reviewLogs: (await db.reviewLogs.toArray()).sort((a, b) => (a.id ?? 0) - (b.id ?? 0)),
      dailyStats: (await db.dailyStats.toArray()).sort((a, b) => a.date.localeCompare(b.date)),
      writingEntries: await db.writingEntries.toArray(),
      settingsNoSecrets: (await db.settings.toArray())
        .filter((s) => s.key !== 'llmApiKey' && s.key !== 'pushClientId')
        .sort((a, b) => a.key.localeCompare(b.key)),
    };

    await clearAllTables();
    // Target device already has its own local pushClientId that MUST NOT be overwritten
    await db.settings.put({ key: 'pushClientId', value: 'target-phone-own-uuid' });

    const summary = await importDatabaseBackup(json);
    expect(summary.cardsCount).toBe(2);
    expect(summary.reviewLogsCount).toBe(2);
    expect(summary.dailyStatsCount).toBe(2);
    expect(summary.writingEntriesCount).toBe(1);

    // Local device pushClientId is preserved across import
    expect((await db.settings.get('pushClientId'))?.value).toBe('target-phone-own-uuid');
    expect((await getAppSettings()).notifications.botNotificationsEnabled).toBe(false);

    const afterImport = {
      cards: (await db.cards.toArray()).sort((a, b) => a.id.localeCompare(b.id)),
      reviewLogs: (await db.reviewLogs.toArray()).sort((a, b) => (a.id ?? 0) - (b.id ?? 0)),
      dailyStats: (await db.dailyStats.toArray()).sort((a, b) => a.date.localeCompare(b.date)),
      writingEntries: await db.writingEntries.toArray(),
      settingsNoSecrets: (await db.settings.toArray())
        .filter((s) => s.key !== 'llmApiKey' && s.key !== 'pushClientId')
        .sort((a, b) => a.key.localeCompare(b.key)),
    };

    expect(afterImport).toEqual(beforeWipe);
  });

  it('imports legacy v1 backups without writingEntries or botNotificationsEnabled cleanly', async () => {
    const legacyV1 = JSON.stringify({
      app: 'FoxyEng',
      schemaVersion: 1,
      exportedAt: '2026-12-20T00:00:00.000Z',
      tables: {
        cards: [],
        reviewLogs: [],
        settings: [{ key: 'theme', value: 'dark' }],
        dailyStats: [],
      },
    });

    const summary = await importDatabaseBackup(legacyV1);
    expect(summary.writingEntriesCount).toBe(0);
    expect(await db.writingEntries.count()).toBe(0);
    expect((await getAppSettings()).notifications.botNotificationsEnabled).toBe(true);
  });

  it('rejects corrupted JSON and foreign schemas without erasing existing data', async () => {
    await seedRealisticDatabase(new Date('2026-12-24T10:00:00.000Z'));

    const snapshotCards = await db.cards.toArray();
    const snapshotWriting = await db.writingEntries.toArray();

    await expect(importDatabaseBackup('{not-valid-json')).rejects.toThrow(/JSON/);
    await expect(
      importDatabaseBackup(JSON.stringify({ app: 'OtherApp', version: 99 }))
    ).rejects.toThrow(/Неверный формат/);

    expect(await db.cards.toArray()).toEqual(snapshotCards);
    expect(await db.writingEntries.toArray()).toEqual(snapshotWriting);
  });

  it('computes 7-day backup reminder status correctly', () => {
    const now = new Date('2026-12-25T12:00:00.000Z');
    expect(shouldRemindBackup({ lastBackupAt: null, hasProgress: false, now }).shouldRemind).toBe(
      false
    );
    expect(shouldRemindBackup({ lastBackupAt: null, hasProgress: true, now }).reason).toBe('never');
    expect(
      shouldRemindBackup({ lastBackupAt: '2026-12-22T12:00:00.000Z', hasProgress: true, now })
        .shouldRemind
    ).toBe(false);
    expect(
      shouldRemindBackup({ lastBackupAt: '2026-12-10T12:00:00.000Z', hasProgress: true, now })
        .reason
    ).toBe('stale');
  });
});
