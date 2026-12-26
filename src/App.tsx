import { lazy, Suspense, useEffect } from 'react';
import { Flame, BookOpen, Languages, AlertCircle, BarChart3, Loader2, RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Mascot } from '@/components/Mascot';
import { cn } from '@/lib/utils';
import {
  bindTelegramBackButton,
  bindTelegramSafeAreaEvents,
  initTelegramApp,
} from './core/telegram/telegramService';
import { useAppStore, type AppTab } from './store/useAppStore';
import { TodayView } from './features/today/TodayView';
import { GrammarView } from './features/grammar/GrammarView';
import { SessionView } from './features/session/SessionView';

const VocabularyView = lazy(() =>
  import('./features/vocabulary/VocabularyView').then((m) => ({ default: m.VocabularyView }))
);
const MistakesView = lazy(() =>
  import('./features/mistakes/MistakesView').then((m) => ({ default: m.MistakesView }))
);
const SettingsView = lazy(() =>
  import('./features/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const WritingView = lazy(() =>
  import('./features/writing/WritingView').then((m) => ({ default: m.WritingView }))
);
const PlacementFlow = lazy(() =>
  import('./features/placement/PlacementFlow').then((m) => ({ default: m.PlacementFlow }))
);

function ViewFallback() {
  return (
    <div className="flex min-h-48 items-center justify-center gap-2 text-xs text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin text-primary" />
      <span>Загружаем раздел…</span>
    </div>
  );
}

const NAV_ITEMS: ReadonlyArray<{ id: AppTab; label: string; icon: typeof Flame }> = [
  { id: 'today', label: 'Сегодня', icon: Flame },
  { id: 'grammar', label: 'Правила', icon: BookOpen },
  { id: 'mistakes', label: 'Ошибки', icon: AlertCircle },
  { id: 'vocabulary', label: 'Словарь', icon: Languages },
  { id: 'settings', label: 'Прогресс', icon: BarChart3 },
];

export default function App() {
  const isReady = useAppStore((s) => s.isReady);
  const error = useAppStore((s) => s.error);
  const theme = useAppStore((s) => s.settings.theme);
  const activeTab = useAppStore((s) => s.activeTab);
  const selectedGrammarId = useAppStore((s) => s.selectedGrammarId);
  const session = useAppStore((s) => s.session);
  const isWritingOpen = useAppStore((s) => s.isWritingOpen);
  const isPlacementOpen = useAppStore((s) => s.isPlacementOpen);
  const activeMistakes = useAppStore((s) => s.activeMistakes);
  const drillById = useAppStore((s) => s.catalog.drillById);
  const initialize = useAppStore((s) => s.initialize);
  const clearError = useAppStore((s) => s.clearError);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const setSelectedGrammarId = useAppStore((s) => s.setSelectedGrammarId);
  const closeWriting = useAppStore((s) => s.closeWriting);
  const closePlacement = useAppStore((s) => s.closePlacement);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    return bindTelegramSafeAreaEvents();
  }, []);

  useEffect(() => {
    if (theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.classList.toggle('dark', mq.matches);
      initTelegramApp(mq.matches);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    if (session) return;
    if (isPlacementOpen) {
      return bindTelegramBackButton(true, closePlacement);
    }
    if (isWritingOpen) {
      return bindTelegramBackButton(true, closeWriting);
    }
    if (activeTab === 'grammar' && selectedGrammarId !== null) {
      return bindTelegramBackButton(true, () => setSelectedGrammarId(null));
    }
    return bindTelegramBackButton(false, () => {});
  }, [
    session,
    isPlacementOpen,
    isWritingOpen,
    activeTab,
    selectedGrammarId,
    closePlacement,
    closeWriting,
    setSelectedGrammarId,
  ]);

  const activeMistakesCount = activeMistakes.filter((m) => drillById.has(m.drillId)).length;
  const isSessionInProgress = Boolean(session && !session.completed);
  const isFocusedFlow = Boolean(session || isPlacementOpen);
  const showUpdateBanner = needRefresh && !isSessionInProgress && !isPlacementOpen;

  if (!isReady) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <span className="text-sm font-medium">Загружаем FoxyEng…</span>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground lg:flex-row">
      {/* Desktop sidebar navigation */}
      {!isFocusedFlow && (
        <aside
          aria-label="Основная навигация"
          className="hidden shrink-0 border-r border-border bg-card/80 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:flex-col lg:p-4"
        >
          <div className="flex items-center gap-2.5 px-2 pb-5 pt-1">
            <Mascot mood="idle" size="sm" alt="FoxyEng" className="h-10 max-w-10" />
            <div>
              <div className="text-base font-bold leading-tight tracking-tight text-foreground">
                FoxyEng
              </div>
              <div className="text-[11px] text-muted-foreground">Offline-first PWA</div>
            </div>
          </div>

          <nav className="flex flex-1 flex-col gap-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = !isWritingOpen && activeTab === id;
              const showBadge = id === 'mistakes' && activeMistakesCount > 0;
              return (
                <Button
                  key={id}
                  variant={active ? 'secondary' : 'ghost'}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(id)}
                  className={cn(
                    'pressable min-h-11 w-full justify-between rounded-xl px-3 text-sm',
                    active
                      ? 'bg-[var(--primary-soft)] font-semibold text-[var(--primary-soft-foreground)] hover:bg-[var(--primary-soft)]'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4.5 w-4.5" strokeWidth={active ? 2.2 : 1.8} />
                    <span>{label}</span>
                  </span>
                  {showBadge && (
                    <Badge variant="destructive" size="sm" className="tabular-nums rounded-full px-1.5">
                      {activeMistakesCount > 99 ? '99+' : activeMistakesCount}
                    </Badge>
                  )}
                </Button>
              );
            })}
          </nav>
        </aside>
      )}

      {/* Main viewport */}
      <main
        className={cn(
          'mx-auto flex w-full flex-1 flex-col px-4 pt-4 pt-safe sm:px-6 lg:py-6',
          isFocusedFlow ? 'max-w-lg pb-4 lg:max-w-xl' : 'max-w-lg pb-safe-nav lg:max-w-2xl lg:pb-8'
        )}
      >
        {showUpdateBanner && (
          <Alert variant="info" className="animate-panel-in mb-4 rounded-2xl">
            <RefreshCw className="h-4 w-4" />
            <AlertTitle className="text-xs font-semibold">
              Доступна новая версия FoxyEng
            </AlertTitle>
            <AlertDescription className="text-[11px]">
              Обновите приложение, чтобы получить свежие паки и улучшения.
            </AlertDescription>
            <AlertAction className="flex items-center gap-1.5">
              <Button
                size="sm"
                onClick={() => void updateServiceWorker(true)}
                className="pressable min-h-11 rounded-xl px-3 text-xs font-semibold"
              >
                Обновить
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Скрыть уведомление об обновлении"
                onClick={() => setNeedRefresh(false)}
                className="pressable min-h-11 min-w-11 rounded-xl"
              >
                <X className="h-4 w-4" />
              </Button>
            </AlertAction>
          </Alert>
        )}

        {error && (
          <Alert variant="error" className="animate-panel-in mb-4 rounded-2xl">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="text-xs font-medium text-destructive-foreground">
              {error}
            </AlertDescription>
            <AlertAction>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Скрыть сообщение об ошибке"
                onClick={clearError}
                className="pressable min-h-11 min-w-11 rounded-xl"
              >
                <X className="h-4 w-4" />
              </Button>
            </AlertAction>
          </Alert>
        )}

        {session ? (
          <SessionView />
        ) : isPlacementOpen ? (
          <Suspense fallback={<ViewFallback />}>
            <PlacementFlow />
          </Suspense>
        ) : isWritingOpen ? (
          <div key="writing" className="animate-item-in">
            <Suspense fallback={<ViewFallback />}>
              <WritingView />
            </Suspense>
          </div>
        ) : (
          <div key={activeTab} className="animate-item-in">
            <Suspense fallback={<ViewFallback />}>
              {activeTab === 'today' && <TodayView />}
              {activeTab === 'grammar' && <GrammarView />}
              {activeTab === 'mistakes' && <MistakesView />}
              {activeTab === 'vocabulary' && <VocabularyView />}
              {activeTab === 'settings' && <SettingsView />}
            </Suspense>
          </div>
        )}
      </main>

      {/* Mobile bottom tab bar (≤5 icons for 375px + safe-area) */}
      {!isFocusedFlow && (
        <nav
          aria-label="Мобильная навигация"
          className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-[var(--surface-nav)] backdrop-blur-md pb-safe lg:hidden"
        >
          <div className="mx-auto grid max-w-lg grid-cols-5 px-1 py-1.5">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = !isWritingOpen && activeTab === id;
              const showBadge = id === 'mistakes' && activeMistakesCount > 0;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(id)}
                  className={cn(
                    'pressable relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'text-[var(--primary-soft-foreground)]'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span
                    className={cn(
                      'relative flex h-7 w-11 items-center justify-center rounded-full transition-colors duration-150',
                      active ? 'bg-[var(--primary-soft)]' : 'bg-transparent'
                    )}
                  >
                    <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.8} />
                    {showBadge && (
                      <Badge
                        variant="destructive"
                        size="sm"
                        className="tabular-nums absolute -right-1 -top-1.5 h-4 min-w-4 rounded-full px-1 text-[10px] font-bold leading-none"
                      >
                        {activeMistakesCount > 99 ? '99+' : activeMistakesCount}
                      </Badge>
                    )}
                  </span>
                  <span className={cn('leading-none', active && 'font-semibold')}>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
