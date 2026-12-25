import { useEffect } from 'react';
import { Flame, BookOpen, Languages, AlertCircle, BarChart3, Loader2 } from 'lucide-react';
import { useAppStore, type AppTab } from './store/useAppStore';
import { TodayView } from './features/today/TodayView';
import { GrammarView } from './features/grammar/GrammarView';
import { VocabularyView } from './features/vocabulary/VocabularyView';
import { MistakesView } from './features/mistakes/MistakesView';
import { SettingsView } from './features/settings/SettingsView';
import { SessionView } from './features/session/SessionView';
import { WritingView } from './features/writing/WritingView';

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
  const activeTab = useAppStore((s) => s.activeTab);
  const session = useAppStore((s) => s.session);
  const isWritingOpen = useAppStore((s) => s.isWritingOpen);
  const activeMistakes = useAppStore((s) => s.activeMistakes);
  const drillById = useAppStore((s) => s.catalog.drillById);
  const initialize = useAppStore((s) => s.initialize);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  const activeMistakesCount = activeMistakes.filter((m) => drillById.has(m.drillId)).length;

  if (!isReady) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[var(--surface-canvas)] text-[var(--text-secondary)]">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
        <span className="text-sm font-medium">Загружаем FoxyEng…</span>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <main
        className={`mx-auto flex w-full max-w-lg flex-1 flex-col px-4 pt-4 pt-safe ${
          session ? 'pb-4' : 'pb-safe-nav'
        }`}
      >
        {error && (
          <div
            role="alert"
            className="animate-panel-in mb-4 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-xs font-medium text-[var(--danger-text)]"
          >
            {error}
          </div>
        )}

        {session ? (
          <SessionView />
        ) : isWritingOpen ? (
          <div key="writing" className="animate-item-in">
            <WritingView />
          </div>
        ) : (
          <div key={activeTab} className="animate-item-in">
            {activeTab === 'today' && <TodayView />}
            {activeTab === 'grammar' && <GrammarView />}
            {activeTab === 'mistakes' && <MistakesView />}
            {activeTab === 'vocabulary' && <VocabularyView />}
            {activeTab === 'settings' && <SettingsView />}
          </div>
        )}
      </main>

      {!session && (
        <nav
          aria-label="Основная навигация"
          className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border-subtle)] bg-[var(--surface-nav)] backdrop-blur-md pb-safe"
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
                  className={`pressable relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium ${
                    active
                      ? 'text-[var(--accent-soft-text)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span
                    className={`relative flex h-7 w-11 items-center justify-center rounded-full transition-colors duration-150 ${
                      active ? 'bg-[var(--accent-soft)]' : 'bg-transparent'
                    }`}
                  >
                    <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.8} />
                    {showBadge && (
                      <span className="tabular-nums absolute -right-0.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[10px] font-bold leading-none text-[var(--danger-fg)]">
                        {activeMistakesCount > 99 ? '99+' : activeMistakesCount}
                      </span>
                    )}
                  </span>
                  <span className={`leading-none ${active ? 'font-semibold' : ''}`}>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
