import { create } from 'zustand';
import { createEmptyCatalog, loadPacks, type ContentCatalog } from '../content/loader';
import { PACK_REGISTRY, type PackRegistryEntry } from '../content/registry';
import {
  computeStreak,
  DEFAULT_SETTINGS,
  ensureCardsSeeded,
  formatLocalDate,
  getAllCards,
  getAllDailyStats,
  getAppSettings,
  getDrillMistakeCounts,
  getReviewLogsCount,
  markSessionCompleted,
  recordDrillResult,
  resetAllProgress,
  saveAppSettings,
  type AppSettings,
  type DailyStatEntry,
  type ThemeMode,
} from '../core/db/database';
import {
  exportDatabaseBackup,
  importDatabaseBackup,
  shouldRemindBackup,
  triggerBackupDownload,
  type BackupReminderStatus,
  type ImportSummary,
} from '../core/db/backup';
import { checkDrillAnswer, type CheckResult, type DrillAnswer } from '../core/evaluator/checker';
import { isCardDue, type StoredCard } from '../core/fsrs/scheduler';
import { buildDailySession, enqueueRetryItem, type SessionItem } from '../core/session/builder';

export type AppTab = 'today' | 'grammar' | 'vocabulary' | 'settings';

export interface ActiveSessionState {
  items: SessionItem[];
  currentIndex: number;
  retryCounter: number;
  warmupCount: number;
  microRuleCount: number;
  drillCount: number;
  correctCount: number;
  mistakeCount: number;
  retriedDrillIds: string[];
  hintVisible: boolean;
  lastResult: CheckResult | null;
  completed: boolean;
}

interface AppStore {
  isReady: boolean;
  isLoading: boolean;
  isSwitchingPacks: boolean;
  error: string | null;
  activeTab: AppTab;
  packRegistry: readonly PackRegistryEntry[];
  activePackIds: string[];
  catalog: ContentCatalog;
  cards: StoredCard[];
  settings: AppSettings;
  dailyStats: DailyStatEntry[];
  reviewLogsCount: number;
  backupReminder: BackupReminderStatus;
  streak: number;
  dueCardsCount: number;
  todayCompletedDrills: number;
  drillMistakeCounts: Record<string, number>;
  selectedGrammarId: string | null;
  session: ActiveSessionState | null;

  initialize: () => Promise<void>;
  refreshData: () => Promise<void>;
  setActiveTab: (tab: AppTab) => void;
  setSelectedGrammarId: (id: string | null) => void;
  setTheme: (theme: ThemeMode) => Promise<void>;
  setDailyGoal: (goal: number) => Promise<void>;
  togglePack: (packId: string) => Promise<void>;

  startSession: (options?: { maxWarmup?: number; maxDrills?: number }) => void;
  revealHint: () => void;
  submitDrillAnswer: (answer: DrillAnswer) => Promise<void>;
  nextSessionStep: () => Promise<void>;
  exitSession: () => void;

  exportBackup: () => Promise<string>;
  importBackup: (rawJson: string) => Promise<ImportSummary>;
  resetProgress: () => Promise<void>;
}

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', isDark);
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

export const useAppStore = create<AppStore>((set, get) => ({
  isReady: false,
  isLoading: false,
  isSwitchingPacks: false,
  error: null,
  activeTab: 'today',
  packRegistry: PACK_REGISTRY,
  activePackIds: [...DEFAULT_SETTINGS.activePackIds],
  catalog: createEmptyCatalog(),
  cards: [],
  settings: DEFAULT_SETTINGS,
  dailyStats: [],
  reviewLogsCount: 0,
  backupReminder: { shouldRemind: false, reason: 'no_progress', daysSinceBackup: null },
  streak: 0,
  dueCardsCount: 0,
  todayCompletedDrills: 0,
  drillMistakeCounts: {},
  selectedGrammarId: null,
  session: null,

  initialize: async () => {
    set({ isLoading: true, error: null });
    try {
      const settings = await getAppSettings();
      applyThemeToDocument(settings.theme);

      const catalog = await loadPacks(settings.activePackIds);
      const grammarIds = catalog.grammarNodes.map((g) => g.id);
      const lexemeIds = catalog.lexemes.map((l) => l.id);

      const [cards, dailyStats, drillMistakeCounts, reviewLogsCount] = await Promise.all([
        ensureCardsSeeded(grammarIds, lexemeIds),
        getAllDailyStats(),
        getDrillMistakeCounts(),
        getReviewLogsCount(),
      ]);

      const now = new Date();
      const todayKey = formatLocalDate(now);
      const todayStat = dailyStats.find((s) => s.date === todayKey);

      set({
        catalog,
        activePackIds: catalog.packs.map((p) => p.id),
        cards,
        settings,
        dailyStats,
        reviewLogsCount,
        backupReminder: computeBackupReminder(settings, dailyStats, reviewLogsCount, now),
        drillMistakeCounts,
        streak: computeStreak(dailyStats, now),
        dueCardsCount: cards.filter((c) => isCardDue(c, now)).length,
        todayCompletedDrills: todayStat?.completedDrills ?? 0,
        isReady: true,
        isLoading: false,
      });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Не удалось инициализировать приложение',
        isLoading: false,
        isReady: true,
      });
    }
  },

  refreshData: async () => {
    const [cards, settings, dailyStats, drillMistakeCounts, reviewLogsCount] = await Promise.all([
      getAllCards(),
      getAppSettings(),
      getAllDailyStats(),
      getDrillMistakeCounts(),
      getReviewLogsCount(),
    ]);
    const now = new Date();
    const todayKey = formatLocalDate(now);
    const todayStat = dailyStats.find((s) => s.date === todayKey);
    applyThemeToDocument(settings.theme);
    set({
      cards,
      settings,
      dailyStats,
      reviewLogsCount,
      backupReminder: computeBackupReminder(settings, dailyStats, reviewLogsCount, now),
      drillMistakeCounts,
      streak: computeStreak(dailyStats, now),
      dueCardsCount: cards.filter((c) => isCardDue(c, now)).length,
      todayCompletedDrills: todayStat?.completedDrills ?? 0,
    });
  },

  setActiveTab: (tab) => set({ activeTab: tab }),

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

  togglePack: async (packId) => {
    const { activePackIds, selectedGrammarId } = get();
    const exists = activePackIds.includes(packId);
    // Всегда оставляем минимум один активный пак.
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
      set({
        catalog,
        activePackIds: savedPackIds,
        settings: updatedSettings,
        selectedGrammarId: nextSelectedGrammarId,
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

  startSession: (options) => {
    const { catalog, cards } = get();
    const built = buildDailySession({
      grammarNodes: catalog.grammarNodes,
      drills: catalog.drills,
      cards,
      maxWarmup: options?.maxWarmup ?? 2,
      maxDrills: options?.maxDrills ?? 8,
    });

    set({
      session: {
        items: built.items,
        currentIndex: 0,
        retryCounter: 0,
        warmupCount: built.warmupCount,
        microRuleCount: built.microRuleCount,
        drillCount: built.drillCount,
        correctCount: 0,
        mistakeCount: 0,
        retriedDrillIds: [],
        hintVisible: false,
        lastResult: null,
        completed: built.items.length === 0,
      },
    });
  },

  revealHint: () => {
    const { session } = get();
    if (!session) return;
    set({ session: { ...session, hintVisible: true } });
  },

  submitDrillAnswer: async (answer) => {
    const { session } = get();
    if (!session || session.lastResult) return;

    const current = session.items[session.currentIndex];
    if (!current || current.stage === 'micro_rule') return;

    const result = checkDrillAnswer(current.drill, answer);
    let nextItems = session.items;
    let nextRetryCounter = session.retryCounter;
    let nextRetriedDrillIds = session.retriedDrillIds;

    if (!result.isCorrect) {
      nextRetryCounter += 1;
      nextItems = enqueueRetryItem(session.items, current.drill, nextRetryCounter);
      if (!nextRetriedDrillIds.includes(current.drill.id)) {
        nextRetriedDrillIds = [...nextRetriedDrillIds, current.drill.id];
      }
    }

    set({
      session: {
        ...session,
        items: nextItems,
        retryCounter: nextRetryCounter,
        retriedDrillIds: nextRetriedDrillIds,
        lastResult: result,
        correctCount: session.correctCount + (result.isCorrect ? 1 : 0),
        mistakeCount: session.mistakeCount + (result.isCorrect ? 0 : 1),
      },
    });

    try {
      await recordDrillResult({
        drillId: current.drill.id,
        grammarNodeId: current.drill.grammarNodeId,
        lexemeIds: current.drill.lexemeIds,
        isCorrect: result.isCorrect,
        usedHint: session.hintVisible,
        isRetry: current.isRetry,
      });
      await get().refreshData();
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Ошибка сохранения прогресса',
      });
    }
  },

  nextSessionStep: async () => {
    const { session } = get();
    if (!session) return;

    const nextIndex = session.currentIndex + 1;
    if (nextIndex >= session.items.length) {
      set({
        session: {
          ...session,
          currentIndex: session.items.length,
          lastResult: null,
          hintVisible: false,
          completed: true,
        },
      });
      try {
        await markSessionCompleted();
        await get().refreshData();
      } catch (err) {
        set({
          error: err instanceof Error ? err.message : 'Ошибка завершения сессии',
        });
      }
      return;
    }

    set({
      session: {
        ...session,
        currentIndex: nextIndex,
        lastResult: null,
        hintVisible: false,
      },
    });
  },

  exitSession: () => {
    set({ session: null });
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
    await resetAllProgress();
    const { catalog } = get();
    await ensureCardsSeeded(
      catalog.grammarNodes.map((g) => g.id),
      catalog.lexemes.map((l) => l.id)
    );
    await get().refreshData();
    set({ session: null });
  },
}));
