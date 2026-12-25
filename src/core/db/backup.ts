import { z } from 'zod';
import { db, saveAppSettings } from './database';

export const BACKUP_REMINDER_DAYS = 7;

const StoredCardBackupSchema = z.object({
  id: z.string().min(1),
  entityType: z.enum(['grammar', 'lexeme']),
  entityId: z.string().min(1),
  due: z.string().min(1),
  stability: z.number(),
  difficulty: z.number(),
  elapsed_days: z.number(),
  scheduled_days: z.number(),
  reps: z.number().int().min(0),
  lapses: z.number().int().min(0),
  learning_steps: z.number().int().min(0),
  state: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  last_review: z.string().nullable(),
});

const ReviewLogBackupSchema = z.object({
  id: z.number().int().optional(),
  cardId: z.string().min(1),
  entityType: z.enum(['grammar', 'lexeme']),
  entityId: z.string().min(1),
  drillId: z.string().min(1),
  isCorrect: z.boolean(),
  usedHint: z.boolean(),
  isRetry: z.boolean(),
  rating: z.number().int().min(1).max(4),
  reviewedAt: z.string().min(1),
});

const SettingBackupSchema = z.object({
  key: z.string().min(1),
  value: z.string(),
});

const DailyStatBackupSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  completedDrills: z.number().int().min(0),
  correctDrills: z.number().int().min(0),
  mistakes: z.number().int().min(0),
  sessionsCompleted: z.number().int().min(0),
});

export const FoxyEngBackupSchema = z.object({
  app: z.literal('FoxyEng'),
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  tables: z.object({
    cards: z.array(StoredCardBackupSchema),
    reviewLogs: z.array(ReviewLogBackupSchema),
    settings: z.array(SettingBackupSchema),
    dailyStats: z.array(DailyStatBackupSchema),
  }),
});

export type FoxyEngBackup = z.infer<typeof FoxyEngBackupSchema>;

export interface ImportSummary {
  cardsCount: number;
  reviewLogsCount: number;
  dailyStatsCount: number;
  exportedAt: string;
}

export interface BackupReminderStatus {
  shouldRemind: boolean;
  reason: 'no_progress' | 'never' | 'stale' | 'ok';
  daysSinceBackup: number | null;
}

/**
 * Чистая функция проверки необходимости напоминания о JSON-бэкапе:
 * срабатывает, если есть прогресс и бэкап никогда не делался или старше maxAgeDays дней.
 */
export function shouldRemindBackup(params: {
  lastBackupAt: string | null;
  hasProgress: boolean;
  now?: Date;
  maxAgeDays?: number;
}): BackupReminderStatus {
  const now = params.now ?? new Date();
  const maxAgeDays = params.maxAgeDays ?? BACKUP_REMINDER_DAYS;

  if (!params.hasProgress) {
    return {
      shouldRemind: false,
      reason: 'no_progress',
      daysSinceBackup: null,
    };
  }

  if (!params.lastBackupAt) {
    return {
      shouldRemind: true,
      reason: 'never',
      daysSinceBackup: null,
    };
  }

  const parsedTime = Date.parse(params.lastBackupAt);
  if (!Number.isFinite(parsedTime)) {
    return {
      shouldRemind: true,
      reason: 'never',
      daysSinceBackup: null,
    };
  }

  const diffMs = Math.max(0, now.getTime() - parsedTime);
  const daysSinceBackup = diffMs / (1000 * 60 * 60 * 24);
  if (daysSinceBackup > maxAgeDays) {
    return {
      shouldRemind: true,
      reason: 'stale',
      daysSinceBackup: Math.floor(daysSinceBackup),
    };
  }

  return {
    shouldRemind: false,
    reason: 'ok',
    daysSinceBackup: Math.floor(daysSinceBackup),
  };
}

/**
 * Экспортирует всю базу данных IndexedDB в валидированный JSON-снимок.
 * Обновляет lastBackupAt в settings перед снятием дампа.
 */
export async function exportDatabaseBackup(now: Date = new Date()): Promise<{
  json: string;
  data: FoxyEngBackup;
}> {
  const exportedAt = now.toISOString();
  await saveAppSettings({ lastBackupAt: exportedAt });

  const [cards, reviewLogs, settings, dailyStats] = await Promise.all([
    db.cards.toArray(),
    db.reviewLogs.toArray(),
    db.settings.toArray(),
    db.dailyStats.toArray(),
  ]);

  const data: FoxyEngBackup = {
    app: 'FoxyEng',
    schemaVersion: 1,
    exportedAt,
    tables: {
      cards,
      reviewLogs,
      settings,
      dailyStats,
    },
  };

  return {
    json: JSON.stringify(data, null, 2),
    data,
  };
}

/**
 * Валидирует структуру JSON ДО очистки таблиц Dexie и атомарно восстанавливает бэкап.
 */
export async function importDatabaseBackup(rawJson: string): Promise<ImportSummary> {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawJson);
  } catch {
    throw new Error('Файл не является корректным JSON.');
  }

  const parsed = FoxyEngBackupSchema.safeParse(parsedJson);
  if (!parsed.success) {
    const details = parsed.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    throw new Error(`Неверный формат бэкапа FoxyEng: ${details}`);
  }

  const backup = parsed.data;

  // Валидация полностью завершена до открытия write-транзакции и очистки таблиц.
  await db.transaction(
    'rw',
    db.cards,
    db.reviewLogs,
    db.settings,
    db.dailyStats,
    async () => {
      await db.cards.clear();
      await db.reviewLogs.clear();
      await db.settings.clear();
      await db.dailyStats.clear();

      if (backup.tables.cards.length > 0) {
        await db.cards.bulkPut(backup.tables.cards);
      }
      if (backup.tables.reviewLogs.length > 0) {
        await db.reviewLogs.bulkPut(backup.tables.reviewLogs);
      }
      if (backup.tables.settings.length > 0) {
        await db.settings.bulkPut(backup.tables.settings);
      }
      if (backup.tables.dailyStats.length > 0) {
        await db.dailyStats.bulkPut(backup.tables.dailyStats);
      }
    }
  );

  return {
    cardsCount: backup.tables.cards.length,
    reviewLogsCount: backup.tables.reviewLogs.length,
    dailyStatsCount: backup.tables.dailyStats.length,
    exportedAt: backup.exportedAt,
  };
}

/**
 * Запускает скачивание файла бэкапа в браузере.
 */
export function triggerBackupDownload(json: string, filename?: string): void {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const name = filename ?? `foxyeng-backup-${dateStamp}.json`;
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
