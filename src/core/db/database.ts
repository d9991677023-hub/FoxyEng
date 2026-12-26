import Dexie, { type Table } from 'dexie';
import type { AudioAccent, AudioRate } from '../audio/types';
import {
  createNewStoredCard,
  deriveDefaultRating,
  makeCardId,
  reviewStoredCard,
  type CardEntityType,
  type ReviewRating,
  type StoredCard,
} from '../fsrs/scheduler';
import type { SessionLength } from '../session/builder';
import type { PlacementSummary } from '../placement/evaluator';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NagLevel,
  type NotificationSchedulePreferences,
} from '../notifications/escalation';
import { DEFAULT_LLM_CONFIG, type LlmConfig, type LlmProviderType } from '../writing/llmClient';
import type { WritingFeedback } from '../writing/schemas';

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

export interface WritingEntry {
  id: string;
  createdAt: string;
  promptId: string;
  grammarNodeId: string;
  userText: string;
  selfCheckPassed: boolean;
  aiFeedback?: WritingFeedback;
}

export interface ActiveMistakeEntry {
  drillId: string;
  totalMistakes: number;
  lastMistakeAt: string;
  lastReviewedAt: string;
  lastRating: number;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export interface NotificationSettings extends NotificationSchedulePreferences {
  pushEnabled: boolean;
  pushClientId: string;
  pushPromptDismissed: boolean;
  botNotificationsEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  ...DEFAULT_NOTIFICATION_PREFERENCES,
  pushEnabled: false,
  pushClientId: '',
  pushPromptDismissed: false,
  botNotificationsEnabled: true,
};

export interface AppSettings {
  theme: ThemeMode;
  dailyGoal: number;
  sessionLength: SessionLength;
  iosInstallDismissed: boolean;
  onboardingCompleted: boolean;
  placementResult: PlacementSummary | null;
  lastBackupAt: string | null;
  activePackIds: string[];
  audioAccent: AudioAccent;
  audioRate: AudioRate;
  autoPlayAudio: boolean;
  hapticsEnabled: boolean;
  uiSoundsEnabled: boolean;
  notifications: NotificationSettings;
  llm: LlmConfig;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  dailyGoal: 10,
  sessionLength: 'standard',
  iosInstallDismissed: false,
  onboardingCompleted: false,
  placementResult: null,
  lastBackupAt: null,
  activePackIds: ['core-tenses-a2', 'irregular-verbs-core'],
  audioAccent: 'en-US',
  audioRate: 1.0,
  autoPlayAudio: false,
  hapticsEnabled: true,
  uiSoundsEnabled: true,
  notifications: DEFAULT_NOTIFICATION_SETTINGS,
  llm: DEFAULT_LLM_CONFIG,
};

/**
 * Ключи настроек, которые никогда не попадают в экспортируемый JSON-бэкап.
 */
export const SENSITIVE_SETTING_KEYS = new Set<string>(['llmApiKey', 'apiKey']);

/**
 * Ключи, привязанные к конкретному устройству (не должны переноситься через JSON-бэкап).
 */
export const DEVICE_LOCAL_SETTING_KEYS = new Set<string>(['pushClientId']);

export function isSensitiveSettingKey(key: string): boolean {
  return SENSITIVE_SETTING_KEYS.has(key) || /api[_-]?key/i.test(key);
}

export function isExcludedFromBackupSettingKey(key: string): boolean {
  return isSensitiveSettingKey(key) || DEVICE_LOCAL_SETTING_KEYS.has(key);
}

const GRAMMAR_SELF_REVIEW_PREFIX = 'grammar-review:';
const DIALOGUE_LOG_PREFIX = 'dialogue:';
const VERB_TRAINER_PREFIX = 'verb-trainer:';
const RATING_AGAIN_VALUE = 1;

export class FoxyEngDatabase extends Dexie {
  cards!: Table<StoredCard, string>;
  reviewLogs!: Table<ReviewLogEntry, number>;
  settings!: Table<SettingEntry, string>;
  dailyStats!: Table<DailyStatEntry, string>;
  writingEntries!: Table<WritingEntry, string>;

  constructor(name = 'FoxyEngDB') {
    super(name);
    this.version(1).stores({
      cards: 'id, entityType, entityId, due, state',
      reviewLogs: '++id, cardId, drillId, reviewedAt, isCorrect',
      settings: 'key',
      dailyStats: 'date',
    });
    this.version(2).stores({
      cards: 'id, entityType, entityId, due, state',
      reviewLogs: '++id, cardId, drillId, reviewedAt, isCorrect',
      settings: 'key',
      dailyStats: 'date',
      writingEntries: 'id, createdAt, promptId, grammarNodeId',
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

export async function getAllReviewLogs(): Promise<ReviewLogEntry[]> {
  return db.reviewLogs.toArray();
}

export async function getReviewLogsCount(): Promise<number> {
  return db.reviewLogs.count();
}

function parseActivePackIds(raw: string | undefined): string[] {
  if (!raw) return [...DEFAULT_SETTINGS.activePackIds];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const ids = parsed.filter(
        (item): item is string => typeof item === 'string' && item.length > 0
      );
      if (ids.length > 0) {
        return ids;
      }
    }
  } catch {
    // fallback to default pack
  }
  return [...DEFAULT_SETTINGS.activePackIds];
}

function parsePlacementSummary(raw: string | undefined): PlacementSummary | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PlacementSummary>;
    if (
      parsed &&
      typeof parsed.completedAt === 'string' &&
      typeof parsed.recommendedLevel === 'string' &&
      Array.isArray(parsed.recommendedPackIds)
    ) {
      return parsed as PlacementSummary;
    }
  } catch {
    // ignore corrupt placement JSON
  }
  return null;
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
  const sessionLengthRaw = map.get('sessionLength');
  const sessionLength: SessionLength =
    sessionLengthRaw === 'quick' || sessionLengthRaw === 'standard' || sessionLengthRaw === 'deep'
      ? sessionLengthRaw
      : DEFAULT_SETTINGS.sessionLength;
  const iosInstallDismissed = map.get('iosInstallDismissed') === 'true';
  const onboardingCompleted = map.get('onboardingCompleted') === 'true';
  const placementResult = parsePlacementSummary(map.get('placementResult'));
  const lastBackupAt = map.get('lastBackupAt') || null;
  const activePackIds = parseActivePackIds(map.get('activePackIds'));
  const accentRaw = map.get('audioAccent');
  const audioAccent: AudioAccent =
    accentRaw === 'en-GB' || accentRaw === 'en-US' ? accentRaw : DEFAULT_SETTINGS.audioAccent;
  const rateRaw = Number(map.get('audioRate'));
  const audioRate: AudioRate =
    rateRaw === 0.85 || rateRaw === 1.0 ? rateRaw : DEFAULT_SETTINGS.audioRate;
  const autoPlayAudio = map.get('autoPlayAudio') === 'true';
  const hapticsRaw = map.get('hapticsEnabled');
  const hapticsEnabled = hapticsRaw === undefined ? DEFAULT_SETTINGS.hapticsEnabled : hapticsRaw === 'true';
  const uiSoundsRaw = map.get('uiSoundsEnabled');
  const uiSoundsEnabled =
    uiSoundsRaw === undefined ? DEFAULT_SETTINGS.uiSoundsEnabled : uiSoundsRaw === 'true';

  const nagRaw = map.get('nagLevel');
  const nagLevel: NagLevel =
    nagRaw === 'gentle' || nagRaw === 'duolingo' || nagRaw === 'drama'
      ? nagRaw
      : DEFAULT_NOTIFICATION_SETTINGS.nagLevel;

  const isValidHhMm = (v: string | undefined): v is string =>
    Boolean(v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim()));

  const reminderTimeRaw = map.get('reminderTime');
  const quietStartRaw = map.get('quietHoursStart');
  const quietEndRaw = map.get('quietHoursEnd');

  const botNotifRaw = map.get('botNotificationsEnabled');
  const botNotificationsEnabled =
    botNotifRaw === undefined
      ? DEFAULT_NOTIFICATION_SETTINGS.botNotificationsEnabled
      : botNotifRaw === 'true';

  const notifications: NotificationSettings = {
    pushEnabled: map.get('pushEnabled') === 'true',
    pushClientId: map.get('pushClientId') || '',
    pushPromptDismissed: map.get('pushPromptDismissed') === 'true',
    botNotificationsEnabled,
    nagLevel,
    reminderTime: isValidHhMm(reminderTimeRaw)
      ? reminderTimeRaw.trim()
      : DEFAULT_NOTIFICATION_SETTINGS.reminderTime,
    quietHoursStart: isValidHhMm(quietStartRaw)
      ? quietStartRaw.trim()
      : DEFAULT_NOTIFICATION_SETTINGS.quietHoursStart,
    quietHoursEnd: isValidHhMm(quietEndRaw)
      ? quietEndRaw.trim()
      : DEFAULT_NOTIFICATION_SETTINGS.quietHoursEnd,
  };

  const providerRaw = map.get('llmProvider');
  const provider: LlmProviderType =
    providerRaw === 'gemini' || providerRaw === 'openai'
      ? providerRaw
      : DEFAULT_LLM_CONFIG.provider;

  const llm: LlmConfig = {
    provider,
    baseUrl: map.get('llmBaseUrl') || DEFAULT_LLM_CONFIG.baseUrl,
    model: map.get('llmModel') || (provider === 'gemini' ? 'gemini-2.5-flash' : DEFAULT_LLM_CONFIG.model),
    apiKey: map.get('llmApiKey') || '',
  };

  return {
    theme,
    dailyGoal,
    sessionLength,
    iosInstallDismissed,
    onboardingCompleted,
    placementResult,
    lastBackupAt,
    activePackIds,
    audioAccent,
    audioRate,
    autoPlayAudio,
    hapticsEnabled,
    uiSoundsEnabled,
    notifications,
    llm,
  };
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
    notifications: partial.notifications
      ? { ...current.notifications, ...partial.notifications }
      : current.notifications,
    llm: partial.llm ? { ...current.llm, ...partial.llm } : current.llm,
  };

  const entries: SettingEntry[] = [
    { key: 'theme', value: merged.theme },
    { key: 'dailyGoal', value: String(merged.dailyGoal) },
    { key: 'sessionLength', value: merged.sessionLength },
    { key: 'iosInstallDismissed', value: String(merged.iosInstallDismissed) },
    { key: 'onboardingCompleted', value: String(merged.onboardingCompleted) },
    {
      key: 'placementResult',
      value: merged.placementResult ? JSON.stringify(merged.placementResult) : '',
    },
    { key: 'lastBackupAt', value: merged.lastBackupAt ?? '' },
    { key: 'activePackIds', value: JSON.stringify(merged.activePackIds) },
    { key: 'audioAccent', value: merged.audioAccent },
    { key: 'audioRate', value: String(merged.audioRate) },
    { key: 'autoPlayAudio', value: String(merged.autoPlayAudio) },
    { key: 'hapticsEnabled', value: String(merged.hapticsEnabled) },
    { key: 'uiSoundsEnabled', value: String(merged.uiSoundsEnabled) },
    { key: 'pushEnabled', value: String(merged.notifications.pushEnabled) },
    { key: 'pushPromptDismissed', value: String(merged.notifications.pushPromptDismissed) },
    {
      key: 'botNotificationsEnabled',
      value: String(merged.notifications.botNotificationsEnabled),
    },
    { key: 'nagLevel', value: merged.notifications.nagLevel },
    { key: 'reminderTime', value: merged.notifications.reminderTime },
    { key: 'quietHoursStart', value: merged.notifications.quietHoursStart },
    { key: 'quietHoursEnd', value: merged.notifications.quietHoursEnd },
    { key: 'llmProvider', value: merged.llm.provider },
    { key: 'llmBaseUrl', value: merged.llm.baseUrl },
    { key: 'llmModel', value: merged.llm.model },
    { key: 'llmApiKey', value: merged.llm.apiKey },
  ];

  if (merged.notifications.pushClientId) {
    entries.push({ key: 'pushClientId', value: merged.notifications.pushClientId });
  }

  await db.settings.bulkPut(entries);
  return merged;
}

export async function saveWritingEntry(entry: WritingEntry): Promise<WritingEntry> {
  await db.writingEntries.put(entry);
  return entry;
}

export async function getAllWritingEntries(): Promise<WritingEntry[]> {
  return db.writingEntries.orderBy('createdAt').reverse().toArray();
}

export async function deleteWritingEntry(id: string): Promise<void> {
  await db.writingEntries.delete(id);
}

export interface RecordDrillPayload {
  drillId: string;
  grammarNodeId: string;
  lexemeIds: string[];
  isCorrect: boolean;
  usedHint: boolean;
  isRetry: boolean;
  ratingOverride?: ReviewRating;
  now?: Date;
}

export async function recordDrillResult(payload: RecordDrillPayload): Promise<StoredCard[]> {
  const now = payload.now ?? new Date();
  const rating =
    payload.ratingOverride ??
    deriveDefaultRating({
      isCorrect: payload.isCorrect,
      usedHint: payload.usedHint,
    });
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

export async function recordGrammarSelfReview(
  grammarNodeId: string,
  rating: ReviewRating,
  now: Date = new Date()
): Promise<StoredCard> {
  const cardId = makeCardId('grammar', grammarNodeId);
  let updatedCard!: StoredCard;

  await db.transaction('rw', db.cards, db.reviewLogs, async () => {
    const existing =
      (await db.cards.get(cardId)) ?? createNewStoredCard('grammar', grammarNodeId, now);
    const outcome = reviewStoredCard(existing, rating, now);
    await db.cards.put(outcome.card);
    updatedCard = outcome.card;

    await db.reviewLogs.add({
      cardId,
      entityType: 'grammar',
      entityId: grammarNodeId,
      drillId: `${GRAMMAR_SELF_REVIEW_PREFIX}${grammarNodeId}`,
      isCorrect: rating !== 'again',
      usedHint: false,
      isRetry: false,
      rating: outcome.rating,
      reviewedAt: now.toISOString(),
    });
  });

  return updatedCard;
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

export function getActiveMistakesFromLogs(logs: ReviewLogEntry[]): ActiveMistakeEntry[] {
  interface AttemptSnapshot {
    drillId: string;
    reviewedAt: string;
    maxId: number;
    isError: boolean;
    rating: number;
  }

  const attemptsByKey = new Map<string, AttemptSnapshot>();

  for (const log of logs) {
    if (
      log.drillId.startsWith(GRAMMAR_SELF_REVIEW_PREFIX) ||
      log.drillId.startsWith(DIALOGUE_LOG_PREFIX) ||
      log.drillId.startsWith(VERB_TRAINER_PREFIX)
    ) {
      continue;
    }
    const key = `${log.drillId}::${log.reviewedAt}`;
    const isError = !log.isCorrect || log.rating === RATING_AGAIN_VALUE;
    const prev = attemptsByKey.get(key);
    if (!prev) {
      attemptsByKey.set(key, {
        drillId: log.drillId,
        reviewedAt: log.reviewedAt,
        maxId: log.id ?? 0,
        isError,
        rating: log.rating,
      });
    } else {
      prev.isError = prev.isError || isError;
      prev.rating = Math.min(prev.rating, log.rating);
      prev.maxId = Math.max(prev.maxId, log.id ?? 0);
    }
  }

  const grouped = new Map<string, AttemptSnapshot[]>();
  for (const attempt of attemptsByKey.values()) {
    const list = grouped.get(attempt.drillId) ?? [];
    list.push(attempt);
    grouped.set(attempt.drillId, list);
  }

  const active: ActiveMistakeEntry[] = [];
  for (const [drillId, attempts] of grouped.entries()) {
    attempts.sort((a, b) => {
      const timeDiff = Date.parse(a.reviewedAt) - Date.parse(b.reviewedAt);
      if (timeDiff !== 0) return timeDiff;
      return a.maxId - b.maxId;
    });

    const latest = attempts[attempts.length - 1];
    if (!latest || !latest.isError) {
      continue;
    }

    const mistakes = attempts.filter((a) => a.isError);
    const lastMistake = mistakes[mistakes.length - 1] ?? latest;

    active.push({
      drillId,
      totalMistakes: mistakes.length,
      lastMistakeAt: lastMistake.reviewedAt,
      lastReviewedAt: latest.reviewedAt,
      lastRating: latest.rating,
    });
  }

  active.sort((a, b) => Date.parse(b.lastMistakeAt) - Date.parse(a.lastMistakeAt));
  return active;
}

export async function getActiveMistakes(): Promise<ActiveMistakeEntry[]> {
  const logs = await db.reviewLogs.toArray();
  return getActiveMistakesFromLogs(logs);
}

export function getDrillMistakeCountsFromLogs(logs: ReviewLogEntry[]): Record<string, number> {
  const countedAttempts = new Set<string>();
  const counts: Record<string, number> = {};

  for (const log of logs) {
    if (
      log.drillId.startsWith(GRAMMAR_SELF_REVIEW_PREFIX) ||
      log.drillId.startsWith(DIALOGUE_LOG_PREFIX) ||
      log.drillId.startsWith(VERB_TRAINER_PREFIX)
    ) {
      continue;
    }
    if (!log.isCorrect || log.rating === RATING_AGAIN_VALUE) {
      const attemptKey = `${log.drillId}::${log.reviewedAt}`;
      if (!countedAttempts.has(attemptKey)) {
        countedAttempts.add(attemptKey);
        counts[log.drillId] = (counts[log.drillId] ?? 0) + 1;
      }
    }
  }
  return counts;
}

export async function getDrillMistakeCounts(): Promise<Record<string, number>> {
  const logs = await db.reviewLogs.toArray();
  return getDrillMistakeCountsFromLogs(logs);
}

export async function recordDialogueCompleted(
  dialogueId: string,
  grammarNodeId: string,
  now: Date = new Date()
): Promise<void> {
  await db.reviewLogs.add({
    cardId: makeCardId('grammar', grammarNodeId),
    entityType: 'grammar',
    entityId: grammarNodeId,
    drillId: `${DIALOGUE_LOG_PREFIX}${dialogueId}`,
    isCorrect: true,
    usedHint: false,
    isRetry: false,
    rating: 3,
    reviewedAt: now.toISOString(),
  });
}

export function getDialogueLastSeenMapFromLogs(logs: ReviewLogEntry[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const log of logs) {
    if (!log.drillId.startsWith(DIALOGUE_LOG_PREFIX)) continue;
    const dialogueId = log.drillId.slice(DIALOGUE_LOG_PREFIX.length);
    const prev = map[dialogueId];
    if (!prev || Date.parse(log.reviewedAt) > Date.parse(prev)) {
      map[dialogueId] = log.reviewedAt;
    }
  }
  return map;
}

export async function getDialogueLastSeenMap(): Promise<Record<string, string>> {
  const logs = await db.reviewLogs.toArray();
  return getDialogueLastSeenMapFromLogs(logs);
}

export interface ProgressSnapshot {
  cards: StoredCard[];
  reviewLogs: ReviewLogEntry[];
  writingEntries: WritingEntry[];
  settings: AppSettings;
  dailyStats: DailyStatEntry[];
  reviewLogsCount: number;
  activeMistakes: ActiveMistakeEntry[];
  drillMistakeCounts: Record<string, number>;
  lastDialogueSeenMap: Record<string, string>;
}

/**
 * Читает каждую таблицу ровно один раз (в одной read-транзакции) и выводит
 * производные агрегаты чистыми функциями. Раньше `reviewLogs` читался 4 раза
 * на каждое обновление UI, что заметно тормозило при большой истории.
 */
export async function loadProgressSnapshot(): Promise<ProgressSnapshot> {
  const [cards, reviewLogs, writingEntries, settings, dailyStats] = await db.transaction(
    'r',
    [db.cards, db.reviewLogs, db.writingEntries, db.settings, db.dailyStats],
    () =>
      Promise.all([
        getAllCards(),
        getAllReviewLogs(),
        getAllWritingEntries(),
        getAppSettings(),
        getAllDailyStats(),
      ])
  );
  return {
    cards,
    reviewLogs,
    writingEntries,
    settings,
    dailyStats,
    reviewLogsCount: reviewLogs.length,
    activeMistakes: getActiveMistakesFromLogs(reviewLogs),
    drillMistakeCounts: getDrillMistakeCountsFromLogs(reviewLogs),
    lastDialogueSeenMap: getDialogueLastSeenMapFromLogs(reviewLogs),
  };
}

export async function recordVerbAttempt(params: {
  lexemeId: string;
  isCorrect: boolean;
  mode: 'forms' | 'context';
  isRetry: boolean;
  now?: Date;
}): Promise<StoredCard> {
  const now = params.now ?? new Date();
  const rating: ReviewRating = params.isCorrect ? (params.isRetry ? 'hard' : 'good') : 'again';
  const cardId = makeCardId('lexeme', params.lexemeId);
  let updatedCard!: StoredCard;

  await db.transaction('rw', db.cards, db.reviewLogs, db.dailyStats, async () => {
    const existing =
      (await db.cards.get(cardId)) ?? createNewStoredCard('lexeme', params.lexemeId, now);
    const outcome = reviewStoredCard(existing, rating, now);
    await db.cards.put(outcome.card);
    updatedCard = outcome.card;

    await db.reviewLogs.add({
      cardId,
      entityType: 'lexeme',
      entityId: params.lexemeId,
      drillId: `${VERB_TRAINER_PREFIX}${params.mode}:${params.lexemeId}`,
      isCorrect: params.isCorrect,
      usedHint: false,
      isRetry: params.isRetry,
      rating: outcome.rating,
      reviewedAt: now.toISOString(),
    });

    const today = formatLocalDate(now);
    const stat = (await db.dailyStats.get(today)) ?? {
      date: today,
      completedDrills: 0,
      correctDrills: 0,
      mistakes: 0,
      sessionsCompleted: 0,
    };
    stat.completedDrills += 1;
    if (params.isCorrect) {
      stat.correctDrills += 1;
    } else {
      stat.mistakes += 1;
    }
    await db.dailyStats.put(stat);
  });

  return updatedCard;
}

export interface StreakStatus {
  streak: number;
  freezeAvailable: boolean;
  freezeUsedThisWeek: boolean;
  frozenDates: string[];
}

/**
 * Возвращает ключ календарной недели (пн–вс) в формате YYYY-Www.
 */
export function getIsoWeekKey(date: Date): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setHours(12, 0, 0, 0);
  const dayNum = copy.getDay() || 7; // Mon=1..Sun=7
  copy.setDate(copy.getDate() + 4 - dayNum);
  const yearStart = new Date(copy.getFullYear(), 0, 1);
  yearStart.setHours(12, 0, 0, 0);
  const weekNo = Math.ceil(((copy.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${copy.getFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Чистый расчёт стрика с автоматическим Streak Freeze:
 * - 1 бесплатная заморозка на календарную неделю (пн–вс);
 * - защищает пропуск ровно 1 дня, если ранее была активность;
 * - пропуск 2 дней подряд сбрасывает стрик.
 */
export function computeStreakWithFreeze(
  stats: DailyStatEntry[],
  now: Date = new Date()
): StreakStatus {
  const activeDates = new Set(
    stats
      .filter((s) => s.completedDrills > 0 || s.sessionsCompleted > 0)
      .map((s) => s.date)
  );

  const currentWeekKey = getIsoWeekKey(now);
  const usedFreezeWeeks = new Set<string>();
  const frozenDates: string[] = [];

  if (activeDates.size === 0) {
    return {
      streak: 0,
      freezeAvailable: true,
      freezeUsedThisWeek: false,
      frozenDates,
    };
  }

  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  cursor.setHours(12, 0, 0, 0);

  // Если сегодня ещё не занимались, начинаем проверку со вчерашнего дня
  if (!activeDates.has(formatLocalDate(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;

  while (true) {
    const key = formatLocalDate(cursor);
    if (activeDates.has(key)) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
      continue;
    }

    // Проверяем, можно ли закрыть пропуск ровно в 1 день заморозкой недели
    const weekKey = getIsoWeekKey(cursor);
    const prevDay = new Date(cursor);
    prevDay.setDate(prevDay.getDate() - 1);
    const prevKey = formatLocalDate(prevDay);

    if (!usedFreezeWeeks.has(weekKey) && activeDates.has(prevKey)) {
      usedFreezeWeeks.add(weekKey);
      frozenDates.push(key);
      cursor.setDate(cursor.getDate() - 1);
      continue;
    }

    break;
  }

  const freezeUsedThisWeek = usedFreezeWeeks.has(currentWeekKey);
  return {
    streak,
    freezeAvailable: !freezeUsedThisWeek,
    freezeUsedThisWeek,
    frozenDates,
  };
}

export function computeStreak(stats: DailyStatEntry[], now: Date = new Date()): number {
  return computeStreakWithFreeze(stats, now).streak;
}

export async function resetAllProgress(): Promise<void> {
  await db.transaction(
    'rw',
    db.cards,
    db.reviewLogs,
    db.dailyStats,
    db.writingEntries,
    async () => {
      await db.cards.clear();
      await db.reviewLogs.clear();
      await db.dailyStats.clear();
      await db.writingEntries.clear();
    }
  );
}
