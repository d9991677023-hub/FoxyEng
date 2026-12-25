import { useRef, useState, type ChangeEvent } from 'react';
import {
  Download,
  Upload,
  Sun,
  Moon,
  Monitor,
  ShieldAlert,
  CheckCircle2,
  Trash2,
  Flame,
  Target,
} from 'lucide-react';
import type { ThemeMode } from '../../core/db/database';
import { useAppStore } from '../../store/useAppStore';

export function SettingsView() {
  const settings = useAppStore((s) => s.settings);
  const backupReminder = useAppStore((s) => s.backupReminder);
  const streak = useAppStore((s) => s.streak);
  const dailyStats = useAppStore((s) => s.dailyStats);
  const drillMistakeCounts = useAppStore((s) => s.drillMistakeCounts);
  const drillById = useAppStore((s) => s.catalog.drillById);
  const setTheme = useAppStore((s) => s.setTheme);
  const setDailyGoal = useAppStore((s) => s.setDailyGoal);
  const exportBackup = useAppStore((s) => s.exportBackup);
  const importBackup = useAppStore((s) => s.importBackup);
  const resetProgress = useAppStore((s) => s.resetProgress);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const totalCompleted = dailyStats.reduce((sum, s) => sum + s.completedDrills, 0);
  const totalCorrect = dailyStats.reduce((sum, s) => sum + s.correctDrills, 0);
  const accuracy = totalCompleted > 0 ? Math.round((totalCorrect / totalCompleted) * 100) : 0;

  const topMistakes = Object.entries(drillMistakeCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  const handleExport = async () => {
    try {
      await exportBackup();
      setStatusMessage({ type: 'ok', text: 'JSON-бэкап успешно скачан.' });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Ошибка при экспорте бэкапа.',
      });
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = await importBackup(text);
      setStatusMessage({
        type: 'ok',
        text: `Восстановлено: ${summary.cardsCount} карточек, ${summary.reviewLogsCount} записей.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Не удалось импортировать файл.',
      });
    } finally {
      event.target.value = '';
    }
  };

  const handleReset = async () => {
    await resetProgress();
    setStatusMessage({ type: 'ok', text: 'Прогресс сброшен, карточки созданы заново.' });
  };

  const themes: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [
    { id: 'light', label: 'Светлая', icon: Sun },
    { id: 'dark', label: 'Тёмная', icon: Moon },
    { id: 'system', label: 'Системная', icon: Monitor },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Прогресс и бэкап</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Все данные хранятся локально в IndexedDB. Делай бэкап для защиты от очистки кэша iOS.
        </p>
      </div>

      {/* Stats */}
      <section className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-900">
          <Flame className="mx-auto h-4 w-4 text-orange-500" />
          <div className="mt-1 text-xl font-bold">{streak}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">стрик</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-900">
          <Target className="mx-auto h-4 w-4 text-emerald-500" />
          <div className="mt-1 text-xl font-bold">{accuracy}%</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">точность</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-900">
          <CheckCircle2 className="mx-auto h-4 w-4 text-sky-500" />
          <div className="mt-1 text-xl font-bold">{totalCompleted}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">дриллов</div>
        </div>
      </section>

      {/* Theme */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-semibold">Тема оформления</h2>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {themes.map(({ id, label, icon: Icon }) => {
            const active = settings.theme === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => void setTheme(id)}
                className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-medium transition ${
                  active
                    ? 'border-orange-500 bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <span className="text-sm font-medium">Дневная цель</span>
          <div className="flex items-center gap-2">
            {[5, 10, 15].map((goal) => (
              <button
                key={goal}
                type="button"
                onClick={() => void setDailyGoal(goal)}
                className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition ${
                  settings.dailyGoal === goal
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {goal}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Backup */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Резервная копия JSON</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {settings.lastBackupAt
                ? `Последний экспорт: ${new Date(settings.lastBackupAt).toLocaleString('ru-RU')}`
                : 'Экспорт ещё не выполнялся'}
            </p>
            {backupReminder.shouldRemind && (
              <p className="mt-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                {backupReminder.reason === 'never'
                  ? 'Рекомендуем сделать первый бэкап прогресса.'
                  : `Прошло более 7 дней (${backupReminder.daysSinceBackup} дн.) — пора обновить копию.`}
              </p>
            )}
          </div>
          <ShieldAlert
            className={`h-4 w-4 shrink-0 ${
              backupReminder.shouldRemind ? 'text-amber-500' : 'text-emerald-500'
            }`}
          />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-orange-500 px-3 text-sm font-semibold text-white transition hover:bg-orange-600 active:scale-[0.99]"
          >
            <Download className="h-4 w-4" />
            Экспорт JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.99] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Upload className="h-4 w-4" />
            Импорт JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
        </div>

        {statusMessage && (
          <div
            className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${
              statusMessage.type === 'ok'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
            }`}
          >
            {statusMessage.text}
          </div>
        )}
      </section>

      {/* Top mistakes */}
      {topMistakes.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold">Частые ошибки (история по drillId)</h2>
          <ul className="mt-2.5 space-y-2 text-xs">
            {topMistakes.map(([drillId, count]) => {
              const drill = drillById.get(drillId);
              return (
                <li
                  key={drillId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/70"
                >
                  <span className="truncate font-medium">
                    {drill ? drill.promptRu : drillId}
                  </span>
                  <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                    {count}×
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Danger zone */}
      <button
        type="button"
        onClick={() => void handleReset()}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 px-4 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/30"
      >
        <Trash2 className="h-4 w-4" />
        Сбросить весь прогресс
      </button>
    </div>
  );
}
