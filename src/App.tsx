import { useEffect } from 'react';
import { Flame, BookOpen, Languages, BarChart3, Loader2 } from 'lucide-react';
import { useAppStore, type AppTab } from './store/useAppStore';
import { TodayView } from './features/today/TodayView';
import { GrammarView } from './features/grammar/GrammarView';
import { VocabularyView } from './features/vocabulary/VocabularyView';
import { SettingsView } from './features/settings/SettingsView';
import { SessionView } from './features/session/SessionView';

const NAV_ITEMS: ReadonlyArray<{ id: AppTab; label: string; icon: typeof Flame }> = [
  { id: 'today', label: 'Сегодня', icon: Flame },
  { id: 'grammar', label: 'Грамматика', icon: BookOpen },
  { id: 'vocabulary', label: 'Словарь', icon: Languages },
  { id: 'settings', label: 'Прогресс', icon: BarChart3 },
];

export default function App() {
  const isReady = useAppStore((s) => s.isReady);
  const error = useAppStore((s) => s.error);
  const activeTab = useAppStore((s) => s.activeTab);
  const session = useAppStore((s) => s.session);
  const initialize = useAppStore((s) => s.initialize);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  if (!isReady) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-300">
        <Loader2 className="h-7 w-7 animate-spin text-orange-500" />
        <span className="text-sm font-medium">Загружаем FoxyEng...</span>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <main
        className={`mx-auto w-full max-w-md flex-1 px-4 pt-4 pt-safe ${
          session ? 'pb-8 pb-safe' : 'pb-safe-nav'
        }`}
      >
        {error && (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        {session ? (
          <SessionView />
        ) : (
          <>
            {activeTab === 'today' && <TodayView />}
            {activeTab === 'grammar' && <GrammarView />}
            {activeTab === 'vocabulary' && <VocabularyView />}
            {activeTab === 'settings' && <SettingsView />}
          </>
        )}
      </main>

      {!session && (
        <nav
          aria-label="Основная навигация"
          className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe dark:border-slate-800 dark:bg-slate-950/95"
        >
          <div className="mx-auto grid max-w-md grid-cols-4 px-2 py-1.5">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition active:scale-95 ${
                    active
                      ? 'text-orange-600 dark:text-orange-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
