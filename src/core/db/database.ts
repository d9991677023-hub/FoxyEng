import Dexie, { type Table } from 'dexie';
import {
  createNewStoredCard,
  makeCardId,
  ratingFromAttempt,
  reviewStoredCard,
  type CardEntityType,
  type StoredCard,
} from '../fsrs/scheduler';

export interface ReviewLogEntry {
  id?: number;
  cardId: string;
  entityType: CardEntityType;
  entityId: string;
  drillId: string;
  isCorrect: boolean;
  usedHint: boolean;
  isRetry: boolean;
  rating: number;
  reviewedAt: string;
}

export interface SettingEntry {
  key: string;
  value: string;
}

export interface DailyStatEntry {
  date: string; // YYYY-MM-DD (local date)
  completedDrills: number;
  correctDrills: number;
  mistakes: number;
  sessionsCompleted: number;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export interface AppSettings {
  theme: ThemeMode;
  dailyGoal: number;
  lastBackupAt: string | null;
  activePackIds: string[];
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  dailyGoal: 10,
  lastBackupAt: null,
  activePackIds: ['core-tenses-a2'],
};

export class FoxyEngDatabase extends Dexie {
  cards!: Table<StoredCard, string>;
  reviewLogs!: Table<ReviewLogEntry, number>;
  settings!: Table<SettingEntry, string>;
  dailyStats!: Table<DailyStatEntry, string>;

  constructor(name = 'FoxyEngDB') {
    super(name);
    this.version(1).stores({
      cards: 'id, entityType, entityId, due, state',
      reviewLogs: '++id, cardId, drillId, reviewedAt, isCorrect',
      settings: 'key',
      dailyStats: 'date',
    });
  }
}

export const db = new FoxyEngDatabase();

export function formatLocalDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function ensureCardsSeeded(
  grammarIds: string[],
  lexemeIds: string[],
  now: Date = new Date()
): Promise<StoredCard[]> {
  const existing = await db.cards.toArray();
  const existingIds = new Set(existing.map((c) => c.id));
  const missing: StoredCard[] = [];

  for (const id of grammarIds) {
    const cardId = makeCardId('grammar', id);
    if (!existingIds.has(cardId)) {
      missing.push(createNewStoredCard('grammar', id, now));
    }
  }

  for (const id of lexemeIds) {
    const cardId = makeCardId('lexeme', id);
    if (!existingIds.has(cardId)) {
      missing.push(createNewStoredCard('lexeme', id, now));
    }
  }

  if (missing.length > 0) {
    await db.cards.bulkPut(missing);
    return [...existing, ...missing];
  }

  return existing;
}

export async function getAllCards(): Promise<StoredCard[]> {
  return db.cards.toArray();
}

export async function getReviewLogsCount(): Promise<number> {
  return db.reviewLogs.count();
}

function parseActivePackIds(raw: string | undefined): string[] {
  if (!raw) return [...DEFAULT_SETTINGS.activePackIds];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const ids = parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
      if (ids.length > 0) {
        return ids;
      }
    }
  } catch {
    // fallback to default pack
  }
  return [...DEFAULT_SETTINGS.activePackIds];
}

export async function getAppSettings(): Promise<AppSettings> {
  const rows = await db.settings.toArray();
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const themeRaw = map.get('theme');
  const theme: ThemeMode =
    themeRaw === 'light' || themeRaw === 'dark' || themeRaw === 'system'
      ? themeRaw
      : DEFAULT_SETTINGS.theme;
  const dailyGoalRaw = Number(map.get('dailyGoal'));
  const dailyGoal =
    Number.isFinite(dailyGoalRaw) && dailyGoalRaw >= 3 && dailyGoalRaw <= 50
      ? Math.round(dailyGoalRaw)
      : DEFAULT_SETTINGS.dailyGoal;
  const lastBackupAt = map.get('lastBackupAt') || null;
  const activePackIds = parseActivePackIds(map.get('activePackIds'));

  return { theme, dailyGoal, lastBackupAt, activePackIds };
}

export async function saveAppSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getAppSettings();
  const merged: AppSettings = {
    ...current,
    ...partial,
    activePackIds:
      partial.activePackIds && partial.activePackIds.length > 0
        ? partial.activePackIds
        : current.activePackIds,
  };
  await db.settings.bulkPut([
    { key: 'theme', value: merged.theme },
    { key: 'dailyGoal', value: String(merged.dailyGoal) },
    { key: 'lastBackupAt', value: merged.lastBackupAt ?? '' },
    { key: 'activePackIds', value: JSON.stringify(merged.activePackIds) },
  ]);
  return merged;
}

export interface RecordDrillPayload {
  drillId: string;
  grammarNodeId: string;
  lexemeIds: string[];
  isCorrect: boolean;
  usedHint: boolean;
  isRetry: boolean;
  now?: Date;
}

/**
 * Обновляет FSRS-состояние грамматики и лексем, пишет reviewLog и обновляет dailyStats.
 */
export async function recordDrillResult(payload: RecordDrillPayload): Promise<StoredCard[]> {
  const now = payload.now ?? new Date();
  const rating = ratingFromAttempt(payload.isCorrect, payload.usedHint, payload.isRetry);
  const targets: Array<{ type: CardEntityType; id: string }> = [
    { type: 'grammar', id: payload.grammarNodeId },
    ...payload.lexemeIds.map((id) => ({ type: 'lexeme' as const, id })),
  ];

  const updatedCards: StoredCard[] = [];

  await db.transaction('rw', db.cards, db.reviewLogs, db.dailyStats, async () => {
    for (const target of targets) {
      const cardId = makeCardId(target.type, target.id);
      const existing =
        (await db.cards.get(cardId)) ?? createNewStoredCard(target.type, target.id, now);
      const outcome = reviewStoredCard(existing, rating, now);
      await db.cards.put(outcome.card);
      updatedCards.push(outcome.card);

      await db.reviewLogs.add({
        cardId,
        entityType: target.type,
        entityId: target.id,
        drillId: payload.drillId,
        isCorrect: payload.isCorrect,
        usedHint: payload.usedHint,
        isRetry: payload.isRetry,
        rating: outcome.rating,
        reviewedAt: now.toISOString(),
      });
    }

    const today = formatLocalDate(now);
    const stat = (await db.dailyStats.get(today)) ?? {
      date: today,
      completedDrills: 0,
      correctDrills: 0,
      mistakes: 0,
      sessionsCompleted: 0,
    };

    stat.completedDrills += 1;
    if (payload.isCorrect) {
      stat.correctDrills += 1;
    } else {
      stat.mistakes += 1;
    }
    await db.dailyStats.put(stat);
  });

  return updatedCards;
}

export async function markSessionCompleted(now: Date = new Date()): Promise<DailyStatEntry> {
  const today = formatLocalDate(now);
  const stat = (await db.dailyStats.get(today)) ?? {
    date: today,
    completedDrills: 0,
    correctDrills: 0,
    mistakes: 0,
    sessionsCompleted: 0,
  };
  stat.sessionsCompleted += 1;
  await db.dailyStats.put(stat);
  return stat;
}

export async function getAllDailyStats(): Promise<DailyStatEntry[]> {
  return db.dailyStats.orderBy('date').reverse().toArray();
}

export async function getDrillMistakeCounts(): Promise<Record<string, number>> {
  const logs = await db.reviewLogs.filter((log) => !log.isCorrect).toArray();
  const counts: Record<string, number> = {};
  for (const log of logs) {
    counts[log.drillId] = (counts[log.drillId] ?? 0) + 1;
  }
  return counts;
}

export function computeStreak(stats: DailyStatEntry[], now: Date = new Date()): number {
  const activeDates = new Set(
    stats
      .filter((s) => s.completedDrills > 0 || s.sessionsCompleted > 0)
      .map((s) => s.date)
  );

  let streak = 0;
  const cursor = new Date(now);
  cursor.setHours(12, 0, 0, 0);

  // Если сегодня ещё не было активности, разрешаем засчитать стрик, закончившийся вчера.
  if (!activeDates.has(formatLocalDate(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (activeDates.has(formatLocalDate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

export async function resetAllProgress(): Promise<void> {
  await db.transaction('rw', db.cards, db.reviewLogs, db.dailyStats, async () => {
    await db.cards.clear();
    await db.reviewLogs.clear();
    await db.dailyStats.clear();
  });
}
