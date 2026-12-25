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
  ChevronDown,
  ChevronUp,
  KeyRound,
  Loader2,
} from 'lucide-react';
import type { ThemeMode } from '../../core/db/database';
import { testLlmConnection, type LlmProviderType } from '../../core/writing/llmClient';
import { useAppStore } from '../../store/useAppStore';
import { ProgressDashboard } from '../progress/ProgressDashboard';
import { VocabularyExportSection } from './VocabularyExportSection';

export function SettingsView() {
  const progressSubTab = useAppStore((s) => s.progressSubTab);
  const setProgressSubTab = useAppStore((s) => s.setProgressSubTab);
  const settings = useAppStore((s) => s.settings);
  const backupReminder = useAppStore((s) => s.backupReminder);
  const streak = useAppStore((s) => s.streak);
  const dailyStats = useAppStore((s) => s.dailyStats);
  const drillMistakeCounts = useAppStore((s) => s.drillMistakeCounts);
  const drillById = useAppStore((s) => s.catalog.drillById);
  const setTheme = useAppStore((s) => s.setTheme);
  const setDailyGoal = useAppStore((s) => s.setDailyGoal);
  const setAudioAccent = useAppStore((s) => s.setAudioAccent);
  const setAudioRate = useAppStore((s) => s.setAudioRate);
  const setAutoPlayAudio = useAppStore((s) => s.setAutoPlayAudio);
  const updateLlmSettings = useAppStore((s) => s.updateLlmSettings);
  const audioManifestStats = useAppStore((s) => s.audioManifestStats);
  const isCachingAudio = useAppStore((s) => s.isCachingAudio);
  const audioCacheProgress = useAppStore((s) => s.audioCacheProgress);
  const cacheOfflineAudio = useAppStore((s) => s.cacheOfflineAudio);
  const exportBackup = useAppStore((s) => s.exportBackup);
  const importBackup = useAppStore((s) => s.importBackup);
  const resetProgress = useAppStore((s) => s.resetProgress);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [llmOpen, setLlmOpen] = useState(false);
  const [isTestingLlm, setIsTestingLlm] = useState(false);
  const [llmTestStatus, setLlmTestStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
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
      setStatusMessage({ type: 'ok', text: 'JSON-бэкап успешно скачан (API-ключи исключены).' });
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
        text: `Восстановлено: ${summary.cardsCount} карточек, ${summary.reviewLogsCount} записей, ${summary.writingEntriesCount} писем.`,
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

  const handleTestLlm = async () => {
    setIsTestingLlm(true);
    setLlmTestStatus(null);
    try {
      await testLlmConnection(settings.llm);
      setLlmTestStatus({ type: 'ok', text: 'Соединение успешно установлено.' });
    } catch (err) {
      setLlmTestStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Не удалось подключиться к API.',
      });
    } finally {
      setIsTestingLlm(false);
    }
  };

  const handleReset = async () => {
    await resetProgress();
    setStatusMessage({ type: 'ok', text: 'Прогресс сброшен, карточки созданы заново.' });
  };

  const themes: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [
    { id: 'light', label: 'Светлая', icon: Sun },
    { id: 'dark', label: 'Тёмная', icon: Moon },
    { id: 'system', label: 'Система', icon: Monitor },
  ];

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-[var(--text-primary)]">
          Прогресс
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Аналитика FSRS, экспорт словаря, бэкап и настройки.
        </p>
      </header>

      {/* Sub-tab switcher */}
      <div className="surface-subtle grid grid-cols-2 gap-1 rounded-2xl p-1">
        {([
          { id: 'analytics', label: 'Аналитика FSRS' },
          { id: 'settings', label: 'Настройки и экспорт' },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setProgressSubTab(tab.id)}
            className={`pressable min-h-11 rounded-xl px-2 text-xs font-semibold ${
              progressSubTab === tab.id
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Unified hairline stats strip */}
      <section className="surface-card grid grid-cols-3 divide-x divide-[var(--border-subtle)] rounded-2xl">
        <div className="p-3.5 text-center">
          <Flame className="mx-auto h-4 w-4 text-[var(--accent)]" />
          <div className="tabular-nums mt-1 text-xl font-bold leading-tight text-[var(--text-primary)]">
            {streak}
          </div>
          <div className="text-xs text-[var(--text-muted)]">стрик</div>
        </div>
        <div className="p-3.5 text-center">
          <Target className="mx-auto h-4 w-4 text-[var(--success)]" />
          <div className="tabular-nums mt-1 text-xl font-bold leading-tight text-[var(--text-primary)]">
            {accuracy}%
          </div>
          <div className="text-xs text-[var(--text-muted)]">точность</div>
        </div>
        <div className="p-3.5 text-center">
          <CheckCircle2 className="mx-auto h-4 w-4 text-[var(--info)]" />
          <div className="tabular-nums mt-1 text-xl font-bold leading-tight text-[var(--text-primary)]">
            {totalCompleted}
          </div>
          <div className="text-xs text-[var(--text-muted)]">дриллов</div>
        </div>
      </section>

      {progressSubTab === 'analytics' ? (
        <div key="analytics" className="animate-item-in space-y-4">
          <ProgressDashboard />

          {topMistakes.length > 0 && (
            <section className="surface-card overflow-hidden rounded-2xl">
              <div className="border-b border-[var(--border-subtle)] px-4 py-3">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Частые ошибки (drillId)
                </h2>
              </div>
              <ul className="divide-y divide-[var(--border-subtle)] text-xs">
                {topMistakes.map(([drillId, count]) => {
                  const drill = drillById.get(drillId);
                  return (
                    <li
                      key={drillId}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {drill ? drill.promptRu : drillId}
                      </span>
                      <span className="tabular-nums shrink-0 rounded-full bg-[var(--danger-soft)] px-2.5 py-0.5 font-bold text-[var(--danger-text)]">
                        {count}×
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      ) : (
        <div key="settings" className="animate-item-in space-y-4">
          {/* Theme & Goal */}
          <section className="surface-card rounded-2xl p-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Оформление</h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {themes.map(({ id, label, icon: Icon }) => {
                const active = settings.theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => void setTheme(id)}
                    className={`pressable flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-semibold ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-soft-text)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
              <span className="text-sm font-medium text-[var(--text-primary)]">Дневная цель</span>
              <div className="flex items-center gap-1.5">
                {[5, 10, 15].map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => void setDailyGoal(goal)}
                    className={`pressable tabular-nums min-h-11 min-w-11 rounded-xl px-3 text-xs font-semibold ${
                      settings.dailyGoal === goal
                        ? 'bg-[var(--text-primary)] text-[var(--surface-card)]'
                        : 'surface-subtle text-[var(--text-secondary)]'
                    }`}
                  >
                    {goal}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Audio settings */}
          <section className="surface-card space-y-3 rounded-2xl p-4">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Озвучка (MP3 + Web Speech)
            </h2>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Акцент</span>
              <div className="flex gap-1.5">
                {([
                  { id: 'en-US', label: 'US' },
                  { id: 'en-GB', label: 'UK' },
                ] as const).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void setAudioAccent(item.id)}
                    className={`pressable min-h-11 min-w-14 rounded-xl px-3 text-xs font-semibold ${
                      settings.audioAccent === item.id
                        ? 'btn-accent'
                        : 'surface-subtle text-[var(--text-secondary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Скорость</span>
              <div className="flex gap-1.5">
                {([0.85, 1.0] as const).map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => void setAudioRate(rate)}
                    className={`pressable tabular-nums min-h-11 min-w-14 rounded-xl px-3 text-xs font-semibold ${
                      settings.audioRate === rate
                        ? 'bg-[var(--text-primary)] text-[var(--surface-card)]'
                        : 'surface-subtle text-[var(--text-secondary)]'
                    }`}
                  >
                    {rate === 1.0 ? '1.0×' : '0.85×'}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Автоозвучивание после ответа
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  Выключено по умолчанию для iOS Safari.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.autoPlayAudio}
                onChange={(e) => void setAutoPlayAudio(e.target.checked)}
                className="h-5 w-5 shrink-0 accent-[var(--accent)]"
              />
            </label>

            <div className="border-t border-[var(--border-subtle)] pt-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">Офлайн-аудио (MP3)</span>
                <span className="tabular-nums text-[var(--text-muted)]">
                  {audioManifestStats.total} (US: {audioManifestStats['en-US']} / UK:{' '}
                  {audioManifestStats['en-GB']})
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {audioManifestStats.total > 0
                  ? 'Сохрани MP3 в Cache Storage для офлайна.'
                  : 'MP3 ещё не сгенерированы — работает Web Speech API.'}
              </p>
              <button
                type="button"
                disabled={isCachingAudio || audioManifestStats.total === 0}
                onClick={() => void cacheOfflineAudio()}
                className="pressable mt-2.5 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl surface-subtle px-3 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-45"
              >
                <Download className="h-4 w-4" />
                {isCachingAudio && audioCacheProgress
                  ? `Кэширование: ${audioCacheProgress.done} / ${audioCacheProgress.total}`
                  : 'Кэшировать аудио для офлайна'}
              </button>
            </div>
          </section>

          {/* Collapsible BYOK LLM section */}
          <section className="surface-card rounded-2xl p-4">
            <button
              type="button"
              onClick={() => setLlmOpen((v) => !v)}
              className="pressable flex min-h-11 w-full items-center justify-between gap-2 text-left"
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <KeyRound className="h-4 w-4 text-[var(--accent)]" />
                Свой API-ключ для письма
              </span>
              {llmOpen ? (
                <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
              )}
            </button>

            {llmOpen && (
              <div className="animate-panel-in mt-3 space-y-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
                <div className="rounded-xl bg-[var(--warning-soft)] p-3 leading-relaxed text-[var(--warning-text)]">
                  Ключ хранится локально в браузере, запросы уходят напрямую на выбранный URL и{' '}
                  <strong>никогда не попадают</strong> в JSON-бэкап.
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {([
                    { id: 'openai', label: 'OpenAI-compatible' },
                    { id: 'gemini', label: 'Google Gemini' },
                  ] as const).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        const nextModel = p.id === 'gemini' ? 'gemini-2.0-flash' : 'gpt-4o-mini';
                        void updateLlmSettings({
                          provider: p.id as LlmProviderType,
                          model: nextModel,
                        });
                      }}
                      className={`pressable min-h-11 rounded-xl border px-2 text-xs font-semibold ${
                        settings.llm.provider === p.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-soft-text)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {settings.llm.provider === 'openai' && (
                  <label className="block space-y-1">
                    <span className="font-medium text-[var(--text-secondary)]">Base URL</span>
                    <input
                      type="url"
                      value={settings.llm.baseUrl}
                      onChange={(e) => void updateLlmSettings({ baseUrl: e.target.value })}
                      placeholder="https://api.openai.com/v1"
                      className="min-h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    />
                  </label>
                )}

                <label className="block space-y-1">
                  <span className="font-medium text-[var(--text-secondary)]">Модель</span>
                  <input
                    type="text"
                    value={settings.llm.model}
                    onChange={(e) => void updateLlmSettings({ model: e.target.value })}
                    placeholder={
                      settings.llm.provider === 'gemini' ? 'gemini-2.0-flash' : 'gpt-4o-mini'
                    }
                    className="min-h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-[var(--text-secondary)]">API-ключ</span>
                  <input
                    type="password"
                    value={settings.llm.apiKey}
                    onChange={(e) => void updateLlmSettings({ apiKey: e.target.value })}
                    placeholder="sk-… / AIza…"
                    autoComplete="off"
                    className="min-h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </label>

                <button
                  type="button"
                  disabled={!settings.llm.apiKey.trim() || isTestingLlm}
                  onClick={() => void handleTestLlm()}
                  className="pressable surface-subtle flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold text-[var(--text-primary)] disabled:opacity-45"
                >
                  {isTestingLlm && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Проверить соединение
                </button>

                {llmTestStatus && (
                  <div
                    className={`animate-panel-in rounded-xl px-3 py-2 text-xs font-medium ${
                      llmTestStatus.type === 'ok'
                        ? 'bg-[var(--success-soft)] text-[var(--success-text)]'
                        : 'bg-[var(--danger-soft)] text-[var(--danger-text)]'
                    }`}
                  >
                    {llmTestStatus.text}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Vocabulary Anki / CSV export */}
          <VocabularyExportSection />

          {/* JSON Backup */}
          <section className="surface-card space-y-3 rounded-2xl p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Резервная копия JSON
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {settings.lastBackupAt
                    ? `Экспорт: ${new Date(settings.lastBackupAt).toLocaleString('ru-RU')}`
                    : 'Экспорт ещё не выполнялся'}
                </p>
                {backupReminder.shouldRemind && (
                  <p className="mt-1 text-xs font-medium text-[var(--warning-text)]">
                    {backupReminder.reason === 'never'
                      ? 'Рекомендуем сделать первый бэкап прогресса.'
                      : `Прошло ${backupReminder.daysSinceBackup} дн. — пора обновить копию.`}
                  </p>
                )}
              </div>
              <ShieldAlert
                className={`h-4 w-4 shrink-0 ${
                  backupReminder.shouldRemind ? 'text-[var(--warning)]' : 'text-[var(--success)]'
                }`}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleExport()}
                className="pressable btn-accent flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold"
              >
                <Download className="h-4 w-4" />
                Экспорт
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="pressable flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm font-semibold text-[var(--text-primary)]"
              >
                <Upload className="h-4 w-4" />
                Импорт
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
                className={`animate-panel-in rounded-xl px-3 py-2 text-xs font-medium ${
                  statusMessage.type === 'ok'
                    ? 'bg-[var(--success-soft)] text-[var(--success-text)]'
                    : 'bg-[var(--danger-soft)] text-[var(--danger-text)]'
                }`}
              >
                {statusMessage.text}
              </div>
            )}
          </section>

          <button
            type="button"
            onClick={() => void handleReset()}
            className="pressable flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-soft)]/50 px-4 text-xs font-semibold text-[var(--danger-text)]"
          >
            <Trash2 className="h-4 w-4" />
            Сбросить весь прогресс
          </button>
        </div>
      )}
    </div>
  );
}
