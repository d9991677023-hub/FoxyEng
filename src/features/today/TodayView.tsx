import {
  Flame,
  Play,
  Sparkles,
  Clock,
  BookOpenCheck,
  Layers,
  ShieldAlert,
  Download,
  Check,
  Loader2,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

export function TodayView() {
  const streak = useAppStore((s) => s.streak);
  const dueCardsCount = useAppStore((s) => s.dueCardsCount);
  const todayCompletedDrills = useAppStore((s) => s.todayCompletedDrills);
  const dailyGoal = useAppStore((s) => s.settings.dailyGoal);
  const grammarNodesCount = useAppStore((s) => s.catalog.grammarNodes.length);
  const lexemesCount = useAppStore((s) => s.catalog.lexemes.length);
  const drillsCount = useAppStore((s) => s.catalog.drills.length);
  const packRegistry = useAppStore((s) => s.packRegistry);
  const activePackIds = useAppStore((s) => s.activePackIds);
  const isSwitchingPacks = useAppStore((s) => s.isSwitchingPacks);
  const backupReminder = useAppStore((s) => s.backupReminder);
  const startSession = useAppStore((s) => s.startSession);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const togglePack = useAppStore((s) => s.togglePack);
  const exportBackup = useAppStore((s) => s.exportBackup);

  const goalProgress = Math.min(
    100,
    Math.round((todayCompletedDrills / Math.max(1, dailyGoal)) * 100)
  );
  const sessionDrillLabel = Math.min(drillsCount, 10);

  return (
    <div className="space-y-5">
      {/* Backup reminder banner */}
      {backupReminder.shouldRemind && (
        <section className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex min-w-0 items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0 text-xs">
              <div className="font-semibold">
                {backupReminder.reason === 'never'
                  ? 'Сохрани первую резервную копию'
                  : `Бэкап не обновлялся ${backupReminder.daysSinceBackup ?? 7}+ дн.`}
              </div>
              <div className="mt-0.5 opacity-85">
                Защита прогресса от очистки хранилища в iOS Safari.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void exportBackup()}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl bg-amber-600 px-3 text-xs font-semibold text-white transition hover:bg-amber-700 active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </button>
        </section>
      )}

      {/* Hero header */}
      <section className="rounded-3xl bg-gradient-to-br from-orange-500 to-amber-600 p-5 text-white shadow-lg shadow-orange-500/20">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-medium backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5" />
              FoxyEng • Offline-first
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight">Ежедневная тренировка</h1>
            <p className="mt-1 text-sm text-orange-50">
              Разминка FSRS → микро-правило → активный дрилл 5 типов → повтор ошибок.
            </p>
          </div>
          <div className="flex flex-col items-center rounded-2xl bg-white/20 px-3 py-2 text-center backdrop-blur-sm">
            <Flame className="h-5 w-5 text-amber-200" />
            <span className="text-lg font-bold leading-tight">{streak}</span>
            <span className="text-[10px] uppercase tracking-wide text-orange-100">дней</span>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-orange-50">
            <span>Цель на сегодня</span>
            <span>
              {todayCompletedDrills} / {dailyGoal} дриллов
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-black/20">
            <div
              className="h-full rounded-full bg-white transition-all duration-300"
              style={{ width: `${goalProgress}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={isSwitchingPacks || drillsCount === 0}
          onClick={() => startSession()}
          className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3.5 text-base font-bold text-orange-600 shadow-sm transition active:scale-[0.99] hover:bg-orange-50 disabled:opacity-60"
        >
          <Play className="h-5 w-5 fill-current" />
          Начать сессию ({sessionDrillLabel} дриллов)
        </button>
      </section>

      {/* Status grid */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Clock className="h-4 w-4 text-orange-500" />
            К повторению (FSRS)
          </div>
          <div className="mt-2 text-2xl font-bold">{dueCardsCount}</div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {dueCardsCount > 0 ? 'Готовы к разминке' : 'Все карточки повторены'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Layers className="h-4 w-4 text-sky-500" />
            В активных паках
          </div>
          <div className="mt-2 text-2xl font-bold">{drillsCount}</div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {grammarNodesCount} темы • {lexemesCount} глаголов
          </p>
        </div>
      </section>

      {/* Lazy content packs switcher */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Активные контент-паки</h2>
          {isSwitchingPacks && <Loader2 className="h-4 w-4 animate-spin text-orange-500" />}
        </div>
        <div className="mt-3 space-y-2">
          {packRegistry.map((pack) => {
            const active = activePackIds.includes(pack.packId);
            const isLastActive = active && activePackIds.length === 1;
            return (
              <button
                key={pack.packId}
                type="button"
                disabled={isSwitchingPacks || isLastActive}
                onClick={() => void togglePack(pack.packId)}
                className={`flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left transition active:scale-[0.99] disabled:opacity-80 ${
                  active
                    ? 'border-orange-400 bg-orange-50/70 dark:border-orange-700 dark:bg-orange-950/30'
                    : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{pack.title}</span>
                    <span className="rounded-md bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {pack.level}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {pack.topicsPreview.join(' • ')}
                  </p>
                </div>
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                    active
                      ? 'border-orange-500 bg-orange-500 text-white'
                      : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  {active && <Check className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Session roadmap preview */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Структура сегодняшней сессии</h2>
          <button
            type="button"
            onClick={() => setActiveTab('grammar')}
            className="inline-flex items-center gap-1 text-xs font-medium text-orange-600 dark:text-orange-400"
          >
            <BookOpenCheck className="h-3.5 w-3.5" />
            Правила
          </button>
        </div>
        <ol className="mt-3 space-y-2.5 text-sm">
          {[
            { step: '1', title: 'FSRS-разминка', desc: 'Быстрое вспоминание просроченных тем и слов' },
            { step: '2', title: 'Микро-правило', desc: 'Короткий контраст двух времён на одном экране' },
            { step: '3', title: 'Активный дрилл', desc: 'Cloze, трансформация, сборка, поиск ошибки, перевод' },
            { step: '4', title: 'Повтор в хвосте', desc: 'Ошибки автоматически вернутся в конце очереди' },
          ].map((item) => (
            <li key={item.step} className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-bold text-orange-700 dark:bg-orange-950/60 dark:text-orange-300">
                {item.step}
              </span>
              <div>
                <div className="font-medium leading-tight">{item.title}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</div>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
