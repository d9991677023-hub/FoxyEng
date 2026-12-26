import { create } from 'zustand';
import { createEmptyCatalog, loadPacks, type ContentCatalog } from '../content/loader';
import { PACK_REGISTRY, type PackRegistryEntry } from '../content/registry';
import type { Dialogue } from '../content/schemas';
import {
  audioService,
  type AudioAccent,
  type AudioRate,
  type PrecacheProgress,
} from '../core/audio/audioService';
import {
  computeStreakWithFreeze,
  DEFAULT_SETTINGS,
  deleteWritingEntry,
  ensureCardsSeeded,
  formatLocalDate,
  getAppSettings,
  loadProgressSnapshot,
  markSessionCompleted,
  recordDialogueCompleted,
  recordDrillResult,
  recordGrammarSelfReview,
  recordVerbAttempt,
  resetAllProgress,
  saveAppSettings,
  saveWritingEntry,
  type ActiveMistakeEntry,
  type AppSettings,
  type DailyStatEntry,
  type ProgressSnapshot,
  type ReviewLogEntry,
  type StreakStatus,
  type ThemeMode,
  type WritingEntry,
} from '../core/db/database';
import {
  exportDatabaseBackup,
  importDatabaseBackup,
  shouldRemindBackup,
  triggerBackupDownload,
  type BackupReminderStatus,
  type ImportSummary,
} from '../core/db/backup';
import {
  checkDrillAnswer,
  resolveErrorSpottingSentence,
  type CheckResult,
  type DrillAnswer,
} from '../core/evaluator/checker';
import {
  shouldPromptInitialOnboarding,
  type PlacementSummary,
} from '../core/placement/evaluator';
import {
  countDueCards,
  createNewStoredCard,
  deriveDefaultRating,
  makeCardId,
  previewNextIntervals,
  type ReviewRating,
  type StoredCard,
} from '../core/fsrs/scheduler';
import {
  buildDailySession,
  buildDrillLastSeenMap,
  buildMistakesSession,
  enqueueRetryItem,
  type SessionItem,
  type SessionLength,
} from '../core/session/builder';
import {
  clearSessionDraft,
  hydrateSessionItems,
  loadSessionDraft,
  saveSessionDraft,
  toSessionDraftItems,
  type SessionDraft,
} from '../core/session/draft';
import { computeWeakSpots } from '../core/analytics/metrics';
import { hapticsService } from '../core/feedback/hapticsService';
import type { NotificationSchedulePreferences } from '../core/notifications/escalation';
import {
  buildPushSyncPayload,
  clearAppBadgeSafely,
  disableWebPush,
  enableWebPush,
  generatePushClientId,
  getPushCapability,
  resolvePushCapability,
  sendTestPush,
  syncPushState,
  type EnableWebPushResult,
  type PushCapability,
} from '../core/notifications/pushClient';
import { requestPersistentStorage, type StoragePersistenceStatus } from '../core/pwa/storagePersistence';
import {
  buildTelegramBotSyncPayload,
  sendTelegramTestReminder,
  syncTelegramBotStatus,
} from '../core/telegram/botSync';
import {
  getTelegramCloudBackupMeta,
  restoreBackupFromTelegramCloud,
  saveBackupToTelegramCloud,
  type CloudBackupMeta,
} from '../core/telegram/cloudBackup';
import { initTelegramApp, isTelegramMiniApp } from '../core/telegram/telegramService';
import type { VerbTrainerMode } from '../core/verbs/trainer';
import type { LlmConfig } from '../core/writing/llmClient';

export type AppTab = 'today' | 'grammar' | 'vocabulary' | 'mistakes' | 'settings';
export type VocabSubTab = 'lexemes' | 'verbs';
export type ProgressSubTab = 'analytics' | 'settings';
export type SessionMode = 'daily' | 'mistakes';

export interface ActiveSessionState {
  mode: SessionMode;
  /** Тема, если сессия запущена из «Правил» (для кнопки «Пройти ещё раз»). */
  topicGrammarNodeId: string | null;
  items: SessionItem[];
  currentIndex: number;
  retryCounter: number;
  warmupCount: number;
  microRuleCount: number;
  drillCount: number;
  dialogueCount: number;
  correctCount: number;
  mistakeCount: number;
  retriedDrillIds: string[];
  hintVisible: boolean;
  lastResult: CheckResult | null;
  pendingDefaultRating: ReviewRating | null;
  selectedRating: ReviewRating | null;
  pendingIntervalPreview: Record<ReviewRating, Date> | null;
  pendingCheckedAt: string | null;
  isCommittingStep: boolean;
  completed: boolean;
}

export interface AudioManifestStats {
  total: number;
  'en-US': number;
  'en-GB': number;
  generatedAt: string | null;
}

interface AppStore {
  isReady: boolean;
  isLoading: boolean;
  isSwitchingPacks: boolean;
  error: string | null;
  activeTab: AppTab;
  vocabSubTab: VocabSubTab;
  progressSubTab: ProgressSubTab;
  isWritingOpen: boolean;
  writingInitialGrammarId: string | null;
  isPlacementOpen: boolean;
  placementMode: 'welcome' | 'diagnostic';
  packRegistry: readonly PackRegistryEntry[];
  activePackIds: string[];
  catalog: ContentCatalog;
  cards: StoredCard[];
  reviewLogs: ReviewLogEntry[];
  writingEntries: WritingEntry[];
  settings: AppSettings;
  dailyStats: DailyStatEntry[];
  reviewLogsCount: number;
  activeMistakes: ActiveMistakeEntry[];
  lastDialogueSeenMap: Record<string, string>;
  backupReminder: BackupReminderStatus;
  audioManifestStats: AudioManifestStats;
  isCachingAudio: boolean;
  audioCacheProgress: PrecacheProgress | null;
  streak: number;
  streakStatus: StreakStatus;
  /** Изучавшиеся карточки, срок повтора которых наступил (без новых). */
  dueCardsCount: number;
  /** Ещё не изученные карточки (FSRS State.New). */
  newCardsCount: number;
  storagePersistence: StoragePersistenceStatus;
  pushCapability: PushCapability;
  isUpdatingPush: boolean;
  tgCloudBackupMeta: CloudBackupMeta | null;
  isSyncingTgCloud: boolean;
  todayCompletedDrills: number;
  drillMistakeCounts: Record<string, number>;
  selectedGrammarId: string | null;
  session: ActiveSessionState | null;
  sessionDraft: SessionDraft | null;

  initialize: () => Promise<void>;
  refreshData: () => Promise<void>;
  clearError: () => void;
  setActiveTab: (tab: AppTab) => void;
  setVocabSubTab: (tab: VocabSubTab) => void;
  setProgressSubTab: (tab: ProgressSubTab) => void;
  openVerbsTrainer: () => void;
  openWriting: (grammarNodeId?: string) => void;
  closeWriting: () => void;
  openPlacement: (mode?: 'welcome' | 'diagnostic') => void;
  closePlacement: () => void;
  skipOnboarding: () => Promise<void>;
  applyPlacementPlan: (params: {
    activePackIds: string[];
    sessionLength?: SessionLength;
    summary: PlacementSummary;
    nextAction: 'today' | 'start_session' | 'open_weak_theory';
  }) => Promise<void>;
  setSelectedGrammarId: (id: string | null) => void;
  setTheme: (theme: ThemeMode) => Promise<void>;
  setDailyGoal: (goal: number) => Promise<void>;
  setSessionLength: (length: SessionLength) => Promise<void>;
  dismissIosInstall: () => Promise<void>;
  setAudioAccent: (accent: AudioAccent) => Promise<void>;
  setAudioRate: (rate: AudioRate) => Promise<void>;
  setAutoPlayAudio: (enabled: boolean) => Promise<void>;
  setHapticsEnabled: (enabled: boolean) => Promise<void>;
  setUiSoundsEnabled: (enabled: boolean) => Promise<void>;
  refreshPushCapability: () => Promise<PushCapability>;
  toggleWebPush: (enable: boolean) => Promise<EnableWebPushResult>;
  toggleBotNotifications: (enabled: boolean) => Promise<void>;
  updateNotificationPreferences: (partial: Partial<NotificationSchedulePreferences>) => Promise<void>;
  dismissPushPrompt: () => Promise<void>;
  sendTestPushNotification: () => Promise<{ ok: boolean; error?: string }>;
  syncPushNow: () => Promise<boolean>;
  syncTelegramBotNow: () => Promise<boolean>;
  sendTelegramTestNotification: () => Promise<{ ok: boolean; error?: string }>;
  refreshTgCloudBackupMeta: () => Promise<CloudBackupMeta | null>;
  saveBackupToTgCloud: () => Promise<CloudBackupMeta>;
  restoreBackupFromTgCloud: () => Promise<ImportSummary>;
  updateLlmSettings: (partial: Partial<LlmConfig>) => Promise<void>;
  cacheOfflineAudio: () => Promise<PrecacheProgress>;
  togglePack: (packId: string) => Promise<void>;
  reviewGrammarNode: (grammarNodeId: string, rating: ReviewRating) => Promise<void>;
  recordVerbResult: (
    lexemeId: string,
    isCorrect: boolean,
    mode: VerbTrainerMode,
    isRetry: boolean
  ) => Promise<void>;
  addWritingEntry: (entry: WritingEntry) => Promise<void>;
  removeWritingEntry: (id: string) => Promise<void>;

  startSession: (options?: { maxWarmup?: number; maxDrills?: number }) => void;
  startMistakesSession: (grammarNodeId?: string) => void;
  startGrammarTopicSession: (grammarNodeId: string) => void;
  resumeSessionDraft: () => void;
  discardSessionDraft: () => void;
  revealHint: () => void;
  submitDrillAnswer: (answer: DrillAnswer) => void;
  selectPendingRating: (rating: ReviewRating) => void;
  completeDialogueStep: (dialogue: Dialogue, skipped?: boolean) => Promise<void>;
  nextSessionStep: () => Promise<void>;
  /** keepDraft=true — «Сохранить и выйти»: черновик остаётся для продолжения с экрана «Сегодня». */
  exitSession: (options?: { keepDraft?: boolean }) => Promise<void>;

  exportBackup: () => Promise<string>;
  importBackup: (rawJson: string) => Promise<ImportSummary>;
  resetProgress: () => Promise<void>;
}

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', isDark);
  initTelegramApp(isDark);
}

function computeBackupReminder(
  settings: AppSettings,
  dailyStats: DailyStatEntry[],
  reviewLogsCount: number,
  now: Date
): BackupReminderStatus {
  const hasProgress =
    reviewLogsCount > 0 ||
    dailyStats.some((s) => s.completedDrills > 0 || s.sessionsCompleted > 0);
  return shouldRemindBackup({
    lastBackupAt: settings.lastBackupAt,
    hasProgress,
    now,
  });
}

function getSpeakableReferenceText(drill: Extract<SessionItem, { drill: unknown }>['drill']): string {
  switch (drill.type) {
    case 'contrast_cloze': {
      const correctOpt = drill.options.find((o) => o.isCorrect);
      return `${drill.sentenceBefore} ${correctOpt?.text ?? ''} ${drill.sentenceAfter}`
        .replace(/\s+/g, ' ')
        .trim();
    }
    case 'morph_drill':
    case 'micro_translate':
      return drill.canonicalAnswer;
    case 'tile_builder':
      return drill.correctSequence.join(' ');
    case 'error_spotting': {
      return resolveErrorSpottingSentence(drill);
    }
  }
}

function buildDraftFromSession(session: ActiveSessionState): SessionDraft | null {
  if (session.completed || session.items.length === 0 || session.currentIndex >= session.items.length) {
    return null;
  }
  return {
    version: 1,
    mode: session.mode,
    items: toSessionDraftItems(session.items),
    currentIndex: session.currentIndex,
    retryCounter: session.retryCounter,
    warmupCount: session.warmupCount,
    microRuleCount: session.microRuleCount,
    drillCount: session.drillCount,
    dialogueCount: session.dialogueCount,
    correctCount: session.correctCount,
    mistakeCount: session.mistakeCount,
    retriedDrillIds: session.retriedDrillIds,
    updatedAt: new Date().toISOString(),
  };
}

function persistSessionDraft(session: ActiveSessionState): SessionDraft | null {
  const draft = buildDraftFromSession(session);
  if (draft) {
    saveSessionDraft(draft);
  } else {
    clearSessionDraft();
  }
  return draft;
}

/**
 * Переводит снимок прогресса из core/db в поля стора (единый путь для initialize/refreshData).
 */
function deriveProgressState(snapshot: ProgressSnapshot, now: Date) {
  const todayKey = formatLocalDate(now);
  const todayStat = snapshot.dailyStats.find((s) => s.date === todayKey);
  const streakStatus = computeStreakWithFreeze(snapshot.dailyStats, now);
  const due = countDueCards(snapshot.cards, now);
  return {
    cards: snapshot.cards,
    reviewLogs: snapshot.reviewLogs,
    writingEntries: snapshot.writingEntries,
    settings: snapshot.settings,
    dailyStats: snapshot.dailyStats,
    reviewLogsCount: snapshot.reviewLogsCount,
    activeMistakes: snapshot.activeMistakes,
    lastDialogueSeenMap: snapshot.lastDialogueSeenMap,
    drillMistakeCounts: snapshot.drillMistakeCounts,
    backupReminder: computeBackupReminder(
      snapshot.settings,
      snapshot.dailyStats,
      snapshot.reviewLogsCount,
      now
    ),
    streak: streakStatus.streak,
    streakStatus,
    dueCardsCount: due.review,
    newCardsCount: due.fresh,
    todayCompletedDrills: todayStat?.completedDrills ?? 0,
  };
}

function createSessionState(
  params: Pick<ActiveSessionState, 'mode' | 'items' | 'drillCount'> &
    Partial<Pick<ActiveSessionState, 'warmupCount' | 'microRuleCount' | 'dialogueCount' | 'topicGrammarNodeId'>>
): ActiveSessionState {
  return {
    mode: params.mode,
    topicGrammarNodeId: params.topicGrammarNodeId ?? null,
    items: params.items,
    currentIndex: 0,
    retryCounter: 0,
    warmupCount: params.warmupCount ?? 0,
    microRuleCount: params.microRuleCount ?? 0,
    drillCount: params.drillCount,
    dialogueCount: params.dialogueCount ?? 0,
    correctCount: 0,
    mistakeCount: 0,
    retriedDrillIds: [],
    hintVisible: false,
    lastResult: null,
    pendingDefaultRating: null,
    selectedRating: null,
    pendingIntervalPreview: null,
    pendingCheckedAt: null,
    isCommittingStep: false,
    completed: params.items.length === 0,
  };
}

const EMPTY_STREAK_STATUS: StreakStatus = {
  streak: 0,
  freezeAvailable: true,
  freezeUsedThisWeek: false,
  frozenDates: [],
};

function findWeakestTopicTitle(
  catalog: ContentCatalog,
  cards: StoredCard[],
  reviewLogs: ReviewLogEntry[]
): string | null {
  if (catalog.grammarNodes.length === 0 || reviewLogs.length === 0) {
    return null;
  }
  const weakSpots = computeWeakSpots(catalog.grammarNodes, catalog.drills, cards, reviewLogs);
  const candidate =
    weakSpots.find((w) => w.totalAttempts > 0 && w.status === 'critical') ??
    weakSpots.find((w) => w.totalAttempts > 0 && w.status === 'needs_work') ??
    null;
  return candidate?.title ?? null;
}

function isDailyTargetCompleted(
  dailyStats: DailyStatEntry[],
  dailyGoal: number,
  now: Date = new Date()
): boolean {
  const todayKey = formatLocalDate(now);
  const todayStat = dailyStats.find((s) => s.date === todayKey);
  if (!todayStat) return false;
  return todayStat.completedDrills >= dailyGoal || todayStat.sessionsCompleted > 0;
}

export const useAppStore = create<AppStore>((set, get) => ({
  isReady: false,
  isLoading: false,
  isSwitchingPacks: false,
  error: null,
  activeTab: 'today',
  vocabSubTab: 'lexemes',
  progressSubTab: 'analytics',
  isWritingOpen: false,
  writingInitialGrammarId: null,
  isPlacementOpen: false,
  placementMode: 'welcome',
  packRegistry: PACK_REGISTRY,
  activePackIds: [...DEFAULT_SETTINGS.activePackIds],
  catalog: createEmptyCatalog(),
  cards: [],
  reviewLogs: [],
  writingEntries: [],
  settings: DEFAULT_SETTINGS,
  dailyStats: [],
  reviewLogsCount: 0,
  activeMistakes: [],
  lastDialogueSeenMap: {},
  backupReminder: { shouldRemind: false, reason: 'no_progress', daysSinceBackup: null },
  audioManifestStats: { total: 0, 'en-US': 0, 'en-GB': 0, generatedAt: null },
  isCachingAudio: false,
  audioCacheProgress: null,
  streak: 0,
  streakStatus: EMPTY_STREAK_STATUS,
  dueCardsCount: 0,
  newCardsCount: 0,
  storagePersistence: 'unknown',
  pushCapability: getPushCapability({ isSubscribed: false }),
  isUpdatingPush: false,
  tgCloudBackupMeta: null,
  isSyncingTgCloud: false,
  todayCompletedDrills: 0,
  drillMistakeCounts: {},
  selectedGrammarId: null,
  session: null,
  sessionDraft: null,

  initialize: async () => {
    set({ isLoading: true, error: null });
    try {
      const settings = await getAppSettings();
      applyThemeToDocument(settings.theme);
      hapticsService.configure({
        hapticsEnabled: settings.hapticsEnabled,
        uiSoundsEnabled: settings.uiSoundsEnabled,
      });

      const catalog = await loadPacks(settings.activePackIds);
      const grammarIds = catalog.grammarNodes.map((g) => g.id);
      const lexemeIds = catalog.lexemes.map((l) => l.id);

      await ensureCardsSeeded(grammarIds, lexemeIds);
      const snapshot = await loadProgressSnapshot();

      void audioService.initManifest().then(() => {
        set({ audioManifestStats: audioService.getManifestStats() });
      });

      void requestPersistentStorage().then((storagePersistence) => {
        set({ storagePersistence });
      });

      const now = new Date();
      const rawDraft = loadSessionDraft(now);
      const sessionDraft =
        rawDraft && hydrateSessionItems(rawDraft, catalog) ? rawDraft : null;
      if (rawDraft && !sessionDraft) {
        clearSessionDraft();
      }

      const showInitialOnboarding = shouldPromptInitialOnboarding({
        onboardingCompleted: settings.onboardingCompleted,
        totalReviewLogs: snapshot.reviewLogsCount,
      });

      const derived = deriveProgressState(snapshot, now);
      set({
        ...derived,
        catalog,
        activePackIds: catalog.packs.map((p) => p.id),
        sessionDraft,
        isPlacementOpen: showInitialOnboarding,
        placementMode: 'welcome',
        isReady: true,
        isLoading: false,
      });

      if (isDailyTargetCompleted(snapshot.dailyStats, snapshot.settings.dailyGoal, now)) {
        void clearAppBadgeSafely();
      }

      if (isTelegramMiniApp()) {
        void get().syncTelegramBotNow();
        void get().refreshTgCloudBackupMeta();
      } else {
        void resolvePushCapability().then(async (capability) => {
          const shouldBeEnabled = capability === 'subscribed';
          set({ pushCapability: capability });
          if (
            snapshot.settings.notifications.pushEnabled !== shouldBeEnabled &&
            capability !== 'unconfigured'
          ) {
            const syncedSettings = await saveAppSettings({
              notifications: {
                ...snapshot.settings.notifications,
                pushEnabled: shouldBeEnabled,
              },
            });
            set({ settings: syncedSettings });
          }
          if (capability === 'subscribed') {
            void get().syncPushNow();
          }
        });
      }
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Не удалось инициализировать приложение',
        isLoading: false,
        isReady: true,
      });
    }
  },

  refreshData: async () => {
    const snapshot = await loadProgressSnapshot();
    applyThemeToDocument(snapshot.settings.theme);
    hapticsService.configure({
      hapticsEnabled: snapshot.settings.hapticsEnabled,
      uiSoundsEnabled: snapshot.settings.uiSoundsEnabled,
    });
    const now = new Date();
    set(deriveProgressState(snapshot, now));
    if (isDailyTargetCompleted(snapshot.dailyStats, snapshot.settings.dailyGoal, now)) {
      void clearAppBadgeSafely();
    }
  },

  clearError: () => set({ error: null }),

  setActiveTab: (tab) => set({ activeTab: tab, isWritingOpen: false, isPlacementOpen: false }),

  setVocabSubTab: (vocabSubTab) => set({ vocabSubTab }),

  setProgressSubTab: (progressSubTab) => set({ progressSubTab }),

  openVerbsTrainer: () =>
    set({ activeTab: 'vocabulary', vocabSubTab: 'verbs', isWritingOpen: false, isPlacementOpen: false }),

  openWriting: (grammarNodeId) =>
    set({ isWritingOpen: true, isPlacementOpen: false, writingInitialGrammarId: grammarNodeId ?? null }),

  closeWriting: () => set({ isWritingOpen: false }),

  openPlacement: (mode = 'welcome') =>
    set({ isPlacementOpen: true, placementMode: mode, isWritingOpen: false }),

  closePlacement: () => set({ isPlacementOpen: false }),

  skipOnboarding: async () => {
    const updated = await saveAppSettings({ onboardingCompleted: true });
    set({ settings: updated, isPlacementOpen: false });
  },

  applyPlacementPlan: async ({ activePackIds, sessionLength, summary, nextAction }) => {
    const validIds = activePackIds.filter((id) => PACK_REGISTRY.some((p) => p.packId === id));
    const finalPackIds = validIds.length > 0 ? validIds : [...DEFAULT_SETTINGS.activePackIds];

    set({ isSwitchingPacks: true, error: null });
    try {
      const updated = await saveAppSettings({
        activePackIds: finalPackIds,
        ...(sessionLength ? { sessionLength } : {}),
        onboardingCompleted: true,
        placementResult: {
          ...summary,
          recommendedPackIds: finalPackIds,
        },
      });

      const catalog = await loadPacks(updated.activePackIds);
      const cards = await ensureCardsSeeded(
        catalog.grammarNodes.map((g) => g.id),
        catalog.lexemes.map((l) => l.id)
      );
      clearSessionDraft();
      const now = new Date();

      const weakNodeTarget = catalog.grammarById.has(summary.primaryWeakGrammarNodeId)
        ? summary.primaryWeakGrammarNodeId
        : (catalog.grammarNodes[0]?.id ?? null);

      set({
        catalog,
        activePackIds: catalog.packs.map((p) => p.id),
        cards,
        settings: updated,
        dueCardsCount: countDueCards(cards, now).review,
        newCardsCount: countDueCards(cards, now).fresh,
        sessionDraft: null,
        isPlacementOpen: false,
        isSwitchingPacks: false,
        activeTab: nextAction === 'open_weak_theory' ? 'grammar' : 'today',
        selectedGrammarId: nextAction === 'open_weak_theory' ? weakNodeTarget : null,
      });

      if (nextAction === 'start_session') {
        get().startSession();
      }
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Не удалось применить учебный план',
        isSwitchingPacks: false,
      });
    }
  },

  setSelectedGrammarId: (id) => set({ selectedGrammarId: id }),

  setTheme: async (theme) => {
    applyThemeToDocument(theme);
    const updated = await saveAppSettings({ theme });
    set({ settings: updated });
  },

  setDailyGoal: async (goal) => {
    const clamped = Math.max(3, Math.min(50, Math.round(goal)));
    const updated = await saveAppSettings({ dailyGoal: clamped });
    set({ settings: updated });
  },

  setSessionLength: async (sessionLength) => {
    const updated = await saveAppSettings({ sessionLength });
    set({ settings: updated });
  },

  dismissIosInstall: async () => {
    const updated = await saveAppSettings({ iosInstallDismissed: true });
    set({ settings: updated });
  },

  setAudioAccent: async (audioAccent) => {
    const updated = await saveAppSettings({ audioAccent });
    set({ settings: updated });
  },

  setAudioRate: async (audioRate) => {
    const updated = await saveAppSettings({ audioRate });
    set({ settings: updated });
  },

  setAutoPlayAudio: async (autoPlayAudio) => {
    const updated = await saveAppSettings({ autoPlayAudio });
    set({ settings: updated });
  },

  setHapticsEnabled: async (hapticsEnabled) => {
    hapticsService.configure({ hapticsEnabled });
    const updated = await saveAppSettings({ hapticsEnabled });
    set({ settings: updated });
  },

  setUiSoundsEnabled: async (uiSoundsEnabled) => {
    hapticsService.configure({ uiSoundsEnabled });
    const updated = await saveAppSettings({ uiSoundsEnabled });
    set({ settings: updated });
  },

  refreshPushCapability: async () => {
    const capability = await resolvePushCapability();
    set({ pushCapability: capability });
    return capability;
  },

  syncPushNow: async () => {
    const state = get();
    const { notifications, dailyGoal } = state.settings;
    const now = new Date();
    const completedToday = isDailyTargetCompleted(state.dailyStats, dailyGoal, now);
    if (completedToday) {
      void clearAppBadgeSafely();
    }
    if (!notifications.pushEnabled || !notifications.pushClientId) {
      return false;
    }

    const weakTopic = findWeakestTopicTitle(state.catalog, state.cards, state.reviewLogs);
    const payload = buildPushSyncPayload({
      clientId: notifications.pushClientId,
      completedToday,
      streak: state.streak,
      dueCount: state.dueCardsCount,
      weakTopic,
      nagLevel: notifications.nagLevel,
      reminderTime: notifications.reminderTime,
      quietHoursStart: notifications.quietHoursStart,
      quietHoursEnd: notifications.quietHoursEnd,
      now,
    });
    return syncPushState(payload);
  },

  toggleWebPush: async (enable) => {
    const state = get();
    const { notifications, dailyGoal } = state.settings;

    if (!enable) {
      set({ isUpdatingPush: true });
      try {
        await disableWebPush(notifications.pushClientId);
        const updated = await saveAppSettings({
          notifications: { ...notifications, pushEnabled: false },
        });
        const nextCap = await resolvePushCapability();
        set({ settings: updated, pushCapability: nextCap });
        return { ok: true, permission: typeof Notification !== 'undefined' ? Notification.permission : 'default' };
      } finally {
        set({ isUpdatingPush: false });
      }
    }

    // ВАЖНО (iOS 16.4+): никаких await до вызова enableWebPush -> Notification.requestPermission()!
    const clientId = notifications.pushClientId || generatePushClientId();
    const now = new Date();
    const completedToday = isDailyTargetCompleted(state.dailyStats, dailyGoal, now);
    const weakTopic = findWeakestTopicTitle(state.catalog, state.cards, state.reviewLogs);
    const payload = buildPushSyncPayload({
      clientId,
      completedToday,
      streak: state.streak,
      dueCount: state.dueCardsCount,
      weakTopic,
      nagLevel: notifications.nagLevel,
      reminderTime: notifications.reminderTime,
      quietHoursStart: notifications.quietHoursStart,
      quietHoursEnd: notifications.quietHoursEnd,
      now,
    });

    const resultPromise = enableWebPush(payload);
    set({ isUpdatingPush: true });

    try {
      const result = await resultPromise;
      if (result.ok) {
        const updated = await saveAppSettings({
          notifications: {
            ...notifications,
            pushClientId: clientId,
            pushEnabled: true,
            pushPromptDismissed: true,
          },
        });
        set({
          settings: updated,
          pushCapability: 'subscribed',
        });
      } else {
        const nextCap = await resolvePushCapability();
        const updated = await saveAppSettings({
          notifications: {
            ...notifications,
            pushClientId: clientId,
            pushEnabled: false,
          },
        });
        set({
          settings: updated,
          pushCapability: nextCap,
        });
      }
      return result;
    } finally {
      set({ isUpdatingPush: false });
    }
  },

  toggleBotNotifications: async (enabled) => {
    const current = get().settings.notifications;
    const updated = await saveAppSettings({
      notifications: { ...current, botNotificationsEnabled: enabled },
    });
    set({ settings: updated });
    void get().syncTelegramBotNow();
  },

  updateNotificationPreferences: async (partial) => {
    const current = get().settings.notifications;
    const updated = await saveAppSettings({
      notifications: { ...current, ...partial },
    });
    set({ settings: updated });
    if (updated.notifications.pushEnabled) {
      void get().syncPushNow();
    }
    void get().syncTelegramBotNow();
  },

  dismissPushPrompt: async () => {
    const current = get().settings.notifications;
    const updated = await saveAppSettings({
      notifications: { ...current, pushPromptDismissed: true },
    });
    set({ settings: updated });
  },

  sendTestPushNotification: async () => {
    const clientId = get().settings.notifications.pushClientId;
    return sendTestPush(clientId);
  },

  syncTelegramBotNow: async () => {
    if (!isTelegramMiniApp()) {
      return false;
    }
    const state = get();
    const { notifications, dailyGoal } = state.settings;
    const now = new Date();
    const completedToday = isDailyTargetCompleted(state.dailyStats, dailyGoal, now);
    const weakTopic = findWeakestTopicTitle(state.catalog, state.cards, state.reviewLogs);
    const payload = buildTelegramBotSyncPayload({
      completedToday,
      streak: state.streak,
      dueCount: state.dueCardsCount,
      weakTopic,
      nagLevel: notifications.nagLevel,
      reminderTime: notifications.reminderTime,
      quietHoursStart: notifications.quietHoursStart,
      quietHoursEnd: notifications.quietHoursEnd,
      botNotificationsEnabled: notifications.botNotificationsEnabled,
      now,
    });
    return syncTelegramBotStatus(payload);
  },

  sendTelegramTestNotification: async () => {
    return sendTelegramTestReminder();
  },

  refreshTgCloudBackupMeta: async () => {
    const meta = await getTelegramCloudBackupMeta();
    set({ tgCloudBackupMeta: meta });
    return meta;
  },

  saveBackupToTgCloud: async () => {
    set({ isSyncingTgCloud: true });
    try {
      const meta = await saveBackupToTelegramCloud();
      set({ tgCloudBackupMeta: meta });
      await get().refreshData();
      return meta;
    } finally {
      set({ isSyncingTgCloud: false });
    }
  },

  restoreBackupFromTgCloud: async () => {
    set({ isSyncingTgCloud: true });
    try {
      const { meta, summary } = await restoreBackupFromTelegramCloud();
      const settings = await getAppSettings();
      const catalog = await loadPacks(settings.activePackIds);
      await ensureCardsSeeded(
        catalog.grammarNodes.map((g) => g.id),
        catalog.lexemes.map((l) => l.id)
      );
      set({
        catalog,
        activePackIds: catalog.packs.map((p) => p.id),
        tgCloudBackupMeta: meta,
      });
      await get().refreshData();
      void get().syncTelegramBotNow();
      return summary;
    } finally {
      set({ isSyncingTgCloud: false });
    }
  },

  updateLlmSettings: async (partial) => {
    const current = get().settings.llm;
    const updated = await saveAppSettings({ llm: { ...current, ...partial } });
    set({ settings: updated });
  },

  cacheOfflineAudio: async () => {
    set({ isCachingAudio: true, audioCacheProgress: { done: 0, total: 0, failed: 0 } });
    try {
      const progress = await audioService.precacheOfflineAudio(undefined, (p) => {
        set({ audioCacheProgress: p });
      });
      set({ audioManifestStats: audioService.getManifestStats() });
      return progress;
    } finally {
      set({ isCachingAudio: false });
    }
  },

  togglePack: async (packId) => {
    const { activePackIds, selectedGrammarId, sessionDraft } = get();
    const exists = activePackIds.includes(packId);
    if (exists && activePackIds.length === 1) {
      return;
    }
    const nextPackIds = exists
      ? activePackIds.filter((id) => id !== packId)
      : [...activePackIds, packId];

    set({ isSwitchingPacks: true, error: null });
    try {
      const catalog = await loadPacks(nextPackIds);
      const savedPackIds = catalog.packs.map((p) => p.id);
      const updatedSettings = await saveAppSettings({ activePackIds: savedPackIds });
      await ensureCardsSeeded(
        catalog.grammarNodes.map((g) => g.id),
        catalog.lexemes.map((l) => l.id)
      );
      const nextSelectedGrammarId =
        selectedGrammarId && catalog.grammarById.has(selectedGrammarId)
          ? selectedGrammarId
          : null;
      const nextSessionDraft =
        sessionDraft && hydrateSessionItems(sessionDraft, catalog) ? sessionDraft : null;
      if (sessionDraft && !nextSessionDraft) {
        clearSessionDraft();
      }
      set({
        catalog,
        activePackIds: savedPackIds,
        settings: updatedSettings,
        selectedGrammarId: nextSelectedGrammarId,
        sessionDraft: nextSessionDraft,
        isSwitchingPacks: false,
      });
      await get().refreshData();
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Не удалось переключить контент-пак',
        isSwitchingPacks: false,
      });
    }
  },

  reviewGrammarNode: async (grammarNodeId, rating) => {
    try {
      await recordGrammarSelfReview(grammarNodeId, rating);
      await get().refreshData();
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Не удалось сохранить оценку темы',
      });
    }
  },

  recordVerbResult: async (lexemeId, isCorrect, mode, isRetry) => {
    try {
      await recordVerbAttempt({ lexemeId, isCorrect, mode, isRetry });
      await get().refreshData();
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Не удалось сохранить прогресс по глаголу',
      });
    }
  },

  addWritingEntry: async (entry) => {
    await saveWritingEntry(entry);
    await get().refreshData();
  },

  removeWritingEntry: async (id) => {
    await deleteWritingEntry(id);
    await get().refreshData();
  },

  startSession: (options) => {
    const { catalog, cards, reviewLogs, lastDialogueSeenMap, settings } = get();
    const built = buildDailySession({
      grammarNodes: catalog.grammarNodes,
      drills: catalog.drills,
      dialogues: catalog.dialogues,
      lastSeenDialogueIds: lastDialogueSeenMap,
      drillLastSeenMap: buildDrillLastSeenMap(reviewLogs),
      cards,
      sessionLength: settings.sessionLength,
      maxWarmup: options?.maxWarmup,
      maxDrills: options?.maxDrills,
    });

    const nextSession = createSessionState({
      mode: 'daily',
      items: built.items,
      warmupCount: built.warmupCount,
      microRuleCount: built.microRuleCount,
      drillCount: built.drillCount,
      dialogueCount: built.dialogueCount,
    });

    const sessionDraft = persistSessionDraft(nextSession);
    set({
      isWritingOpen: false,
      session: nextSession,
      sessionDraft,
    });
  },

  startMistakesSession: (grammarNodeId) => {
    const { catalog, activeMistakes } = get();
    const filteredIds = activeMistakes
      .filter((m) => {
        const drill = catalog.drillById.get(m.drillId);
        if (!drill) return false;
        return grammarNodeId ? drill.grammarNodeId === grammarNodeId : true;
      })
      .map((m) => m.drillId);

    const built = buildMistakesSession(filteredIds, catalog.packs, { limit: 12 });
    if (built.items.length === 0) return;

    const nextSession = createSessionState({
      mode: 'mistakes',
      items: built.items,
      drillCount: built.drillCount,
    });

    const sessionDraft = persistSessionDraft(nextSession);
    set({
      isWritingOpen: false,
      session: nextSession,
      sessionDraft,
    });
  },

  startGrammarTopicSession: (grammarNodeId) => {
    const { catalog } = get();
    const topicDrillIds = catalog.drills
      .filter((d) => d.grammarNodeId === grammarNodeId)
      .map((d) => d.id);
    const built = buildMistakesSession(topicDrillIds, catalog.packs, { limit: 10 });
    if (built.items.length === 0) return;

    const nextSession = createSessionState({
      mode: 'daily',
      items: built.items,
      drillCount: built.drillCount,
      topicGrammarNodeId: grammarNodeId,
    });

    const sessionDraft = persistSessionDraft(nextSession);
    set({
      isWritingOpen: false,
      session: nextSession,
      sessionDraft,
    });
  },

  resumeSessionDraft: () => {
    const { sessionDraft, catalog } = get();
    if (!sessionDraft) return;
    const hydrated = hydrateSessionItems(sessionDraft, catalog);
    if (!hydrated) {
      clearSessionDraft();
      set({ sessionDraft: null });
      return;
    }

    const resumedSession: ActiveSessionState = {
      mode: sessionDraft.mode,
      topicGrammarNodeId: null,
      items: hydrated.items,
      currentIndex: hydrated.adjustedIndex,
      retryCounter: sessionDraft.retryCounter,
      warmupCount: sessionDraft.warmupCount,
      microRuleCount: sessionDraft.microRuleCount,
      drillCount: sessionDraft.drillCount,
      dialogueCount: sessionDraft.dialogueCount,
      correctCount: sessionDraft.correctCount,
      mistakeCount: sessionDraft.mistakeCount,
      retriedDrillIds: sessionDraft.retriedDrillIds,
      hintVisible: false,
      lastResult: null,
      pendingDefaultRating: null,
      selectedRating: null,
      pendingIntervalPreview: null,
      pendingCheckedAt: null,
      isCommittingStep: false,
      completed: false,
    };

    const updatedDraft = persistSessionDraft(resumedSession);
    set({
      isWritingOpen: false,
      session: resumedSession,
      sessionDraft: updatedDraft,
    });
  },

  discardSessionDraft: () => {
    clearSessionDraft();
    set({ sessionDraft: null });
  },

  revealHint: () => {
    const { session } = get();
    if (!session) return;
    set({ session: { ...session, hintVisible: true } });
  },

  submitDrillAnswer: (answer) => {
    const { session, cards, settings } = get();
    if (!session || session.lastResult) return;

    const current = session.items[session.currentIndex];
    if (!current || current.stage === 'micro_rule' || current.stage === 'dialogue') return;

    const now = new Date();
    const result = checkDrillAnswer(current.drill, answer);
    const defaultRating = deriveDefaultRating({
      isCorrect: result.isCorrect,
      usedHint: session.hintVisible,
    });

    const grammarCardId = makeCardId('grammar', current.drill.grammarNodeId);
    const grammarCard =
      cards.find((c) => c.id === grammarCardId) ??
      createNewStoredCard('grammar', current.drill.grammarNodeId, now);
    const intervalPreview = previewNextIntervals(grammarCard, now);

    hapticsService.trigger(result.isCorrect ? 'success' : 'error');

    if (settings.autoPlayAudio && audioService.isSupported()) {
      audioService.speak(getSpeakableReferenceText(current.drill), {
        accent: settings.audioAccent,
        rate: settings.audioRate,
        audioKey: `drill-${current.drill.id}`,
      });
    }

    set({
      session: {
        ...session,
        lastResult: result,
        pendingDefaultRating: defaultRating,
        selectedRating: defaultRating,
        pendingIntervalPreview: intervalPreview,
        pendingCheckedAt: now.toISOString(),
        correctCount: session.correctCount + (result.isCorrect ? 1 : 0),
        mistakeCount: session.mistakeCount + (result.isCorrect ? 0 : 1),
      },
    });
  },

  selectPendingRating: (rating) => {
    const { session } = get();
    if (!session || !session.lastResult) return;
    set({ session: { ...session, selectedRating: rating } });
  },

  completeDialogueStep: async (dialogue, skipped = false) => {
    const { session } = get();
    if (!session || session.isCommittingStep) return;

    audioService.stop();
    hapticsService.trigger('celebrate');
    const firstGrammarId = dialogue.grammarNodeIds[0];
    set({ session: { ...session, isCommittingStep: true } });

    try {
      if (!skipped && firstGrammarId) {
        await recordDialogueCompleted(dialogue.id, firstGrammarId);
      }
      await markSessionCompleted();
      await get().refreshData();
      void get().syncPushNow();
      void get().syncTelegramBotNow();
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Ошибка завершения диалога',
      });
    } finally {
      clearSessionDraft();
      set({
        sessionDraft: null,
        session: {
          ...session,
          currentIndex: session.items.length,
          hintVisible: false,
          lastResult: null,
          isCommittingStep: false,
          completed: true,
        },
      });
    }
  },

  nextSessionStep: async () => {
    const { session } = get();
    if (!session || session.isCommittingStep) return;

    const current = session.items[session.currentIndex];
    if (!current) return;

    audioService.stop();

    if (current.stage === 'micro_rule') {
      const nextIndex = session.currentIndex + 1;
      const nextSession: ActiveSessionState = {
        ...session,
        currentIndex: nextIndex,
        hintVisible: false,
        lastResult: null,
        completed: nextIndex >= session.items.length,
      };
      const sessionDraft = persistSessionDraft(nextSession);
      set({ session: nextSession, sessionDraft });
      return;
    }

    if (current.stage === 'dialogue') {
      await get().completeDialogueStep(current.dialogue, false);
      return;
    }

    if (!session.lastResult) return;

    const finalRating =
      session.selectedRating ??
      session.pendingDefaultRating ??
      deriveDefaultRating({
        isCorrect: session.lastResult.isCorrect,
        usedHint: session.hintVisible,
      });

    const shouldRetry = !session.lastResult.isCorrect || finalRating === 'again';
    let nextItems = session.items;
    let nextRetryCounter = session.retryCounter;
    let nextRetriedDrillIds = session.retriedDrillIds;

    if (shouldRetry) {
      nextRetryCounter += 1;
      nextItems = enqueueRetryItem(session.items, current.drill, nextRetryCounter);
      if (!nextRetriedDrillIds.includes(current.drill.id)) {
        nextRetriedDrillIds = [...nextRetriedDrillIds, current.drill.id];
      }
    }

    const nextIndex = session.currentIndex + 1;
    const isFinished = nextIndex >= nextItems.length;
    if (isFinished) {
      hapticsService.trigger('celebrate');
    }

    const prevCompletedDrills = get().todayCompletedDrills;
    const prevDailyGoal = get().settings.dailyGoal;

    set({
      session: {
        ...session,
        isCommittingStep: true,
      },
    });

    try {
      await recordDrillResult({
        drillId: current.drill.id,
        grammarNodeId: current.drill.grammarNodeId,
        lexemeIds: current.drill.lexemeIds,
        isCorrect: session.lastResult.isCorrect,
        usedHint: session.hintVisible,
        isRetry: current.isRetry,
        ratingOverride: finalRating,
        now: session.pendingCheckedAt ? new Date(session.pendingCheckedAt) : new Date(),
      });

      if (isFinished) {
        await markSessionCompleted();
      }

      await get().refreshData();

      const afterState = get();
      const justReachedGoal =
        prevCompletedDrills < prevDailyGoal &&
        afterState.todayCompletedDrills >= afterState.settings.dailyGoal;
      if (isFinished || justReachedGoal) {
        void get().syncPushNow();
        void get().syncTelegramBotNow();
      }
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Ошибка сохранения прогресса',
      });
    } finally {
      const nextSession: ActiveSessionState = {
        ...session,
        items: nextItems,
        currentIndex: nextIndex,
        retryCounter: nextRetryCounter,
        retriedDrillIds: nextRetriedDrillIds,
        hintVisible: false,
        lastResult: null,
        pendingDefaultRating: null,
        selectedRating: null,
        pendingIntervalPreview: null,
        pendingCheckedAt: null,
        isCommittingStep: false,
        completed: isFinished,
      };
      const sessionDraft = persistSessionDraft(nextSession);
      set({
        session: nextSession,
        sessionDraft,
      });
    }
  },

  exitSession: async (options) => {
    const { session } = get();
    audioService.stop();

    if (options?.keepDraft && session && !session.completed) {
      if (session.lastResult && !session.isCommittingStep) {
        // Проверенный ответ фиксируем стандартным путём «Далее» (единственная запись FSRS),
        // который также обновляет черновик на следующий шаг.
        await get().nextSessionStep();
      } else {
        persistSessionDraft(session);
      }
      const draft = loadSessionDraft(new Date());
      set({ session: null, sessionDraft: draft });
      return;
    }

    if (session && session.lastResult && !session.isCommittingStep) {
      const current = session.items[session.currentIndex];
      if (current && current.stage !== 'micro_rule' && current.stage !== 'dialogue') {
        const finalRating =
          session.selectedRating ??
          session.pendingDefaultRating ??
          deriveDefaultRating({
            isCorrect: session.lastResult.isCorrect,
            usedHint: session.hintVisible,
          });
        try {
          await recordDrillResult({
            drillId: current.drill.id,
            grammarNodeId: current.drill.grammarNodeId,
            lexemeIds: current.drill.lexemeIds,
            isCorrect: session.lastResult.isCorrect,
            usedHint: session.hintVisible,
            isRetry: current.isRetry,
            ratingOverride: finalRating,
            now: session.pendingCheckedAt ? new Date(session.pendingCheckedAt) : new Date(),
          });
          await get().refreshData();
        } catch {
          // ignore
        }
      }
    }

    clearSessionDraft();
    set({ session: null, sessionDraft: null });
  },

  exportBackup: async () => {
    const { json, data } = await exportDatabaseBackup();
    triggerBackupDownload(json);
    await get().refreshData();
    return data.exportedAt;
  },

  importBackup: async (rawJson) => {
    const summary = await importDatabaseBackup(rawJson);
    const settings = await getAppSettings();
    const catalog = await loadPacks(settings.activePackIds);
    await ensureCardsSeeded(
      catalog.grammarNodes.map((g) => g.id),
      catalog.lexemes.map((l) => l.id)
    );
    set({
      catalog,
      activePackIds: catalog.packs.map((p) => p.id),
    });
    await get().refreshData();
    return summary;
  },

  resetProgress: async () => {
    clearSessionDraft();
    await resetAllProgress();
    const { catalog } = get();
    await ensureCardsSeeded(
      catalog.grammarNodes.map((g) => g.id),
      catalog.lexemes.map((l) => l.id)
    );
    await get().refreshData();
    set({ session: null, sessionDraft: null });
  },
}));
