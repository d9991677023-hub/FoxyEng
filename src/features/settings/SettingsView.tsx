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
  KeyRound,
  Loader2,
  Cloud,
  CloudUpload,
  CloudDownload,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardPanel, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import type { ThemeMode } from '@/core/db/database';
import { hapticsService } from '@/core/feedback/hapticsService';
import { SESSION_LENGTH_PRESETS, type SessionLength } from '@/core/session/builder';
import { isTelegramCloudStorageAvailable } from '@/core/telegram/cloudBackup';
import { isTelegramMiniApp } from '@/core/telegram/telegramService';
import { testLlmConnection, type LlmProviderType } from '@/core/writing/llmClient';
import { useAppStore } from '@/store/useAppStore';
import { ProgressDashboard } from '@/features/progress/ProgressDashboard';
import { NotificationsSection } from './NotificationsSection';
import { VocabularyExportSection } from './VocabularyExportSection';

export function SettingsView() {
  const progressSubTab = useAppStore((s) => s.progressSubTab);
  const setProgressSubTab = useAppStore((s) => s.setProgressSubTab);
  const settings = useAppStore((s) => s.settings);
  const backupReminder = useAppStore((s) => s.backupReminder);
  const storagePersistence = useAppStore((s) => s.storagePersistence);
  const streak = useAppStore((s) => s.streak);
  const dailyStats = useAppStore((s) => s.dailyStats);
  const drillMistakeCounts = useAppStore((s) => s.drillMistakeCounts);
  const drillById = useAppStore((s) => s.catalog.drillById);
  const setTheme = useAppStore((s) => s.setTheme);
  const setDailyGoal = useAppStore((s) => s.setDailyGoal);
  const setSessionLength = useAppStore((s) => s.setSessionLength);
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
  const tgCloudBackupMeta = useAppStore((s) => s.tgCloudBackupMeta);
  const isSyncingTgCloud = useAppStore((s) => s.isSyncingTgCloud);
  const saveBackupToTgCloud = useAppStore((s) => s.saveBackupToTgCloud);
  const restoreBackupFromTgCloud = useAppStore((s) => s.restoreBackupFromTgCloud);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [cloudMessage, setCloudMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [llmOpen, setLlmOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [isTestingLlm, setIsTestingLlm] = useState(false);
  const [llmTestStatus, setLlmTestStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const inTelegram = isTelegramMiniApp();
  const tgCloudAvailable = inTelegram && isTelegramCloudStorageAvailable();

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

  const handleSaveToTgCloud = async () => {
    hapticsService.trigger('tap');
    setCloudMessage(null);
    try {
      const meta = await saveBackupToTgCloud();
      hapticsService.trigger('success');
      setCloudMessage({
        type: 'ok',
        text: `Прогресс сохранён в облако Telegram (фрагментов: ${meta.chunks}, API-ключи исключены).`,
      });
    } catch (err) {
      hapticsService.trigger('error');
      setCloudMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Не удалось сохранить прогресс в Telegram.',
      });
    }
  };

  const handleRestoreFromTgCloud = async () => {
    hapticsService.trigger('tap');
    setCloudMessage(null);
    try {
      const summary = await restoreBackupFromTgCloud();
      hapticsService.trigger('success');
      setCloudMessage({
        type: 'ok',
        text: `Восстановлено из Telegram: ${summary.cardsCount} карточек, ${summary.reviewLogsCount} записей, ${summary.writingEntriesCount} писем.`,
      });
    } catch (err) {
      hapticsService.trigger('error');
      setCloudMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Не удалось восстановить прогресс из Telegram.',
      });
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

  const handleResetConfirm = async () => {
    await resetProgress();
    setResetDialogOpen(false);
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
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-foreground">
          Прогресс
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Аналитика FSRS, экспорт словаря, бэкап и настройки.
        </p>
      </header>

      <Tabs
        value={progressSubTab}
        onValueChange={(value) => {
          if (value === 'analytics' || value === 'settings') setProgressSubTab(value);
        }}
        className="gap-4"
      >
        <TabsList size="lg" className="grid w-full grid-cols-2 rounded-2xl p-1">
          <TabsTab value="analytics" className="min-h-11 rounded-xl text-xs font-semibold">
            Аналитика FSRS
          </TabsTab>
          <TabsTab value="settings" className="min-h-11 rounded-xl text-xs font-semibold">
            Настройки и экспорт
          </TabsTab>
        </TabsList>

        {/* Unified stats strip */}
        <Card className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-2xl">
          <div className="p-3.5 text-center">
            <Flame className="mx-auto h-4 w-4 text-primary" />
            <div className="tabular-nums mt-1 text-xl font-bold leading-tight text-foreground">
              {streak}
            </div>
            <div className="text-xs text-muted-foreground">стрик</div>
          </div>
          <div className="p-3.5 text-center">
            <Target className="mx-auto h-4 w-4 text-[var(--success)]" />
            <div className="tabular-nums mt-1 text-xl font-bold leading-tight text-foreground">
              {accuracy}%
            </div>
            <div className="text-xs text-muted-foreground">точность</div>
          </div>
          <div className="p-3.5 text-center">
            <CheckCircle2 className="mx-auto h-4 w-4 text-[var(--info)]" />
            <div className="tabular-nums mt-1 text-xl font-bold leading-tight text-foreground">
              {totalCompleted}
            </div>
            <div className="text-xs text-muted-foreground">дриллов</div>
          </div>
        </Card>

        <TabsPanel value="analytics" className="animate-item-in space-y-4">
          <ProgressDashboard />

          {topMistakes.length > 0 && (
            <Card className="overflow-hidden rounded-2xl">
              <CardHeader className="px-4 py-3">
                <CardTitle className="text-sm font-semibold">Частые ошибки</CardTitle>
              </CardHeader>
              <Separator />
              <ul className="divide-y divide-border text-xs">
                {topMistakes.map(([drillId, count]) => {
                  const drill = drillById.get(drillId);
                  return (
                    <li
                      key={drillId}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <span className="truncate font-medium text-foreground">
                        {drill ? drill.promptRu : drillId}
                      </span>
                      <Badge variant="error" className="tabular-nums shrink-0 rounded-full font-bold">
                        {count}×
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </TabsPanel>

        <TabsPanel value="settings" className="animate-item-in space-y-4">
          {/* Placement / Level diagnostic */}
          <Card className="rounded-2xl">
            <CardPanel className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-foreground">Уровень и диагностика</h2>
                  {settings.placementResult && (
                    <Badge className="bg-[var(--primary-soft)] text-[11px] font-bold text-[var(--primary-soft-foreground)]">
                      {settings.placementResult.recommendedLevel}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {settings.placementResult
                    ? settings.placementResult.source === 'diagnostic'
                      ? `Тест пройден ${new Date(settings.placementResult.completedAt).toLocaleDateString('ru-RU')}. Можно перепройти в любой момент.`
                      : 'Уровень выбран вручную. Пройди 3-минутный тест для точной карты пробелов.'
                    : 'Пройди короткий адаптивный тест (1–3 мин), чтобы подобрать паки под свой уровень.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => useAppStore.getState().openPlacement('welcome')}
                  className="pressable min-h-11 rounded-xl px-3 text-xs font-semibold"
                >
                  Выбрать уровень
                </Button>
                <Button
                  size="sm"
                  onClick={() => useAppStore.getState().openPlacement('diagnostic')}
                  className="pressable min-h-11 rounded-xl px-3 text-xs font-semibold"
                >
                  {settings.placementResult?.source === 'diagnostic' ? 'Перепройти тест' : 'Пройти тест'}
                </Button>
              </div>
            </CardPanel>
          </Card>

          {/* Theme & Goal */}
          <Card className="rounded-2xl">
            <CardPanel className="space-y-4 p-4">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Оформление</h2>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {themes.map(({ id, label, icon: Icon }) => {
                    const active = settings.theme === id;
                    return (
                      <Button
                        key={id}
                        type="button"
                        variant="outline"
                        onClick={() => void setTheme(id)}
                        className={cn(
                          'pressable flex h-auto min-h-13 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold',
                          active &&
                            'border-primary bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)] hover:bg-[var(--primary-soft)] dark:border-primary dark:bg-[var(--primary-soft)] dark:hover:bg-[var(--primary-soft)]'
                        )}
                      >
                        <Icon className="h-4 w-4" />
                        {label}
                      </Button>
                    );
                  })}
                </div>
              </div>

              <Separator />

              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-foreground">Дневная цель</span>
                <div className="flex items-center gap-1.5">
                  {[5, 10, 15].map((goal) => (
                    <Button
                      key={goal}
                      type="button"
                      variant={settings.dailyGoal === goal ? 'default' : 'secondary'}
                      onClick={() => void setDailyGoal(goal)}
                      className={cn(
                        'pressable tabular-nums min-h-11 min-w-11 rounded-xl px-3 text-xs font-semibold',
                        settings.dailyGoal === goal &&
                          'border-foreground bg-foreground text-background hover:bg-foreground/90'
                      )}
                    >
                      {goal}
                    </Button>
                  ))}
                </div>
              </div>

              <Separator />

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">Объём сессии</span>
                  <span className="text-xs text-muted-foreground">
                    {SESSION_LENGTH_PRESETS[settings.sessionLength].targetTotal} заданий
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['quick', 'standard', 'deep'] as const satisfies readonly SessionLength[]).map(
                    (len) => {
                      const preset = SESSION_LENGTH_PRESETS[len];
                      const active = settings.sessionLength === len;
                      return (
                        <Button
                          key={len}
                          type="button"
                          variant="outline"
                          onClick={() => void setSessionLength(len)}
                          className={cn(
                            'pressable flex h-auto min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-2 text-center',
                            active &&
                              'border-primary bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)] hover:bg-[var(--primary-soft)] dark:border-primary dark:bg-[var(--primary-soft)] dark:hover:bg-[var(--primary-soft)]'
                          )}
                        >
                          <span className="text-xs font-semibold leading-tight">
                            {len === 'quick' ? 'Быстрая' : len === 'standard' ? 'Стандарт' : 'Глубокая'}
                          </span>
                          <span className="tabular-nums text-[11px] font-normal leading-tight opacity-80">
                            {preset.shortLabelRu} • {preset.targetTotal}
                          </span>
                        </Button>
                      );
                    }
                  )}
                </div>
              </div>
            </CardPanel>
          </Card>

          {/* Notifications & Haptics */}
          <NotificationsSection />

          {/* Audio settings */}
          <Card className="rounded-2xl">
            <CardPanel className="space-y-3 p-4">
              <h2 className="text-sm font-semibold text-foreground">Озвучка (MP3 + Web Speech)</h2>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-muted-foreground">Акцент</span>
                <Select
                  value={settings.audioAccent}
                  onValueChange={(value) => {
                    if (value === 'en-US' || value === 'en-GB') void setAudioAccent(value);
                  }}
                >
                  <SelectTrigger className="min-h-11 w-40 rounded-xl bg-background text-xs font-semibold">
                    <SelectValue>
                      {settings.audioAccent === 'en-US' ? 'US (en-US)' : 'UK (en-GB)'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectPopup>
                    <SelectItem value="en-US">US (en-US)</SelectItem>
                    <SelectItem value="en-GB">UK (en-GB)</SelectItem>
                  </SelectPopup>
                </Select>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-muted-foreground">Скорость</span>
                <div className="flex gap-1.5">
                  {([0.85, 1.0] as const).map((rate) => (
                    <Button
                      key={rate}
                      type="button"
                      variant={settings.audioRate === rate ? 'default' : 'secondary'}
                      onClick={() => void setAudioRate(rate)}
                      className={cn(
                        'pressable tabular-nums min-h-11 min-w-14 rounded-xl px-3 text-xs font-semibold',
                        settings.audioRate === rate &&
                          'border-foreground bg-foreground text-background hover:bg-foreground/90'
                      )}
                    >
                      {rate === 1.0 ? '1.0×' : '0.85×'}
                    </Button>
                  ))}
                </div>
              </div>

              <Separator />

              <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-foreground">
                    Автоозвучивание после ответа
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Выключено по умолчанию для iOS Safari.
                  </div>
                </div>
                <Switch
                  checked={settings.autoPlayAudio}
                  onCheckedChange={(checked) => void setAutoPlayAudio(checked)}
                />
              </label>

              <Separator />

              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-foreground">Офлайн-аудио (MP3)</span>
                  <span className="tabular-nums text-muted-foreground">
                    {audioManifestStats.total} (US: {audioManifestStats['en-US']} / UK:{' '}
                    {audioManifestStats['en-GB']})
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {audioManifestStats.total > 0
                    ? 'Сохрани MP3 в Cache Storage для офлайна.'
                    : 'MP3 ещё не сгенерированы — работает Web Speech API.'}
                </p>
                <Button
                  variant="secondary"
                  disabled={isCachingAudio || audioManifestStats.total === 0}
                  onClick={() => void cacheOfflineAudio()}
                  className="pressable mt-2.5 min-h-11 w-full rounded-xl text-xs font-semibold"
                >
                  <Download className="h-4 w-4" />
                  {isCachingAudio && audioCacheProgress
                    ? `Кэширование: ${audioCacheProgress.done} / ${audioCacheProgress.total}`
                    : 'Кэшировать аудио для офлайна'}
                </Button>
              </div>
            </CardPanel>
          </Card>

          {/* Collapsible BYOK LLM section */}
          <Card className="rounded-2xl">
            <Collapsible open={llmOpen} onOpenChange={setLlmOpen}>
              <CollapsibleTrigger
                render={
                  <button
                    type="button"
                    className="pressable flex min-h-13 w-full items-center justify-between gap-2 px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  />
                }
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <KeyRound className="h-4 w-4 text-primary" />
                  Свой API-ключ для письма
                </span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
                    llmOpen && 'rotate-180'
                  )}
                />
              </CollapsibleTrigger>

              <CollapsiblePanel>
                <Separator />
                <div className="space-y-3 p-4 text-xs">
                  <Alert variant="warning" className="rounded-xl py-2.5">
                    <AlertDescription className="text-xs leading-relaxed text-warning-foreground">
                      Ключ хранится локально в браузере, запросы уходят напрямую на выбранный URL и{' '}
                      <strong>никогда не попадают</strong> в JSON-бэкап.
                    </AlertDescription>
                  </Alert>

                  <div className="space-y-1">
                    <span className="font-medium text-muted-foreground">Провайдер</span>
                    <Select
                      value={settings.llm.provider}
                      onValueChange={(value) => {
                        if (value !== 'openai' && value !== 'gemini') return;
                        const nextModel = value === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini';
                        void updateLlmSettings({
                          provider: value as LlmProviderType,
                          model: nextModel,
                        });
                      }}
                    >
                      <SelectTrigger className="min-h-11 w-full rounded-xl bg-background text-xs font-semibold">
                        <SelectValue>
                          {settings.llm.provider === 'gemini'
                            ? 'Google Gemini'
                            : 'OpenAI-compatible'}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectPopup>
                        <SelectItem value="openai">OpenAI-compatible</SelectItem>
                        <SelectItem value="gemini">Google Gemini</SelectItem>
                      </SelectPopup>
                    </Select>
                  </div>

                  {settings.llm.provider === 'openai' && (
                    <label className="block space-y-1">
                      <span className="font-medium text-muted-foreground">Base URL</span>
                      <Input
                        type="url"
                        value={settings.llm.baseUrl}
                        onChange={(e) => void updateLlmSettings({ baseUrl: e.target.value })}
                        placeholder="https://api.openai.com/v1"
                        className="rounded-xl bg-background [&_input]:min-h-11 [&_input]:text-xs"
                      />
                    </label>
                  )}

                  <label className="block space-y-1">
                    <span className="font-medium text-muted-foreground">Модель</span>
                    <Input
                      type="text"
                      value={settings.llm.model}
                      onChange={(e) => void updateLlmSettings({ model: e.target.value })}
                      placeholder={
                        settings.llm.provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini'
                      }
                      className="rounded-xl bg-background [&_input]:min-h-11 [&_input]:text-xs"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-medium text-muted-foreground">API-ключ</span>
                    <Input
                      type="password"
                      value={settings.llm.apiKey}
                      onChange={(e) => void updateLlmSettings({ apiKey: e.target.value })}
                      placeholder="sk-… / AIza…"
                      autoComplete="off"
                      className="rounded-xl bg-background [&_input]:min-h-11 [&_input]:text-xs"
                    />
                  </label>

                  <Button
                    variant="secondary"
                    disabled={!settings.llm.apiKey.trim() || isTestingLlm}
                    onClick={() => void handleTestLlm()}
                    className="pressable min-h-11 w-full rounded-xl text-xs font-semibold"
                  >
                    {isTestingLlm && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Проверить соединение
                  </Button>

                  {llmTestStatus && (
                    <Alert
                      variant={llmTestStatus.type === 'ok' ? 'success' : 'error'}
                      className="animate-panel-in rounded-xl py-2.5"
                    >
                      <AlertDescription
                        className={cn(
                          'text-xs font-medium',
                          llmTestStatus.type === 'ok'
                            ? 'text-success-foreground'
                            : 'text-destructive-foreground'
                        )}
                      >
                        {llmTestStatus.text}
                      </AlertDescription>
                    </Alert>
                  )}
                </div>
              </CollapsiblePanel>
            </Collapsible>
          </Card>

          {/* Vocabulary Anki / CSV export */}
          <VocabularyExportSection />

          {/* Telegram CloudStorage Backup (only inside Telegram Mini App) */}
          {inTelegram && (
            <Card className="rounded-2xl">
              <CardPanel className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">Облако Telegram</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {tgCloudBackupMeta
                        ? `Сохранено: ${new Date(tgCloudBackupMeta.updatedAt).toLocaleString('ru-RU')} (${tgCloudBackupMeta.chunks} ч.)`
                        : tgCloudAvailable
                          ? 'В облаке Telegram ещё нет сохранённой копии'
                          : 'Облако Telegram недоступно в этой версии клиента'}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Синхронизация прогресса между устройствами (API-ключи исключены).
                    </p>
                  </div>
                  <Cloud className="h-4 w-4 shrink-0 text-primary" />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button
                    size="lg"
                    disabled={!tgCloudAvailable || isSyncingTgCloud}
                    onClick={() => void handleSaveToTgCloud()}
                    className="pressable min-h-12 rounded-xl text-xs font-semibold"
                  >
                    {isSyncingTgCloud ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CloudUpload className="h-4 w-4" />
                    )}
                    Сохранить прогресс в Telegram
                  </Button>

                  <Button
                    variant="outline"
                    size="lg"
                    disabled={!tgCloudAvailable || !tgCloudBackupMeta || isSyncingTgCloud}
                    onClick={() => void handleRestoreFromTgCloud()}
                    className="pressable min-h-12 rounded-xl text-xs font-semibold"
                  >
                    <CloudDownload className="h-4 w-4" />
                    Восстановить из Telegram
                  </Button>
                </div>

                {cloudMessage && (
                  <Alert
                    variant={cloudMessage.type === 'ok' ? 'success' : 'error'}
                    className="animate-panel-in rounded-xl py-2.5"
                  >
                    <AlertDescription
                      className={cn(
                        'text-xs font-medium',
                        cloudMessage.type === 'ok'
                          ? 'text-success-foreground'
                          : 'text-destructive-foreground'
                      )}
                    >
                      {cloudMessage.text}
                    </AlertDescription>
                  </Alert>
                )}
              </CardPanel>
            </Card>
          )}

          {/* JSON Backup */}
          <Card className="rounded-2xl">
            <CardPanel className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">Резервная копия JSON</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {settings.lastBackupAt
                      ? `Экспорт: ${new Date(settings.lastBackupAt).toLocaleString('ru-RU')}`
                      : 'Экспорт ещё не выполнялся'}
                  </p>
                  {storagePersistence !== 'unknown' && (
                    <p
                      className={cn(
                        'mt-1 text-[11px] font-medium',
                        storagePersistence === 'persisted'
                          ? 'text-success-foreground'
                          : 'text-muted-foreground'
                      )}
                    >
                      {storagePersistence === 'persisted'
                        ? 'Хранилище браузера защищено от автоочистки'
                        : 'Браузер может очищать локальные данные при нехватке места — сохраняй JSON-бэкап'}
                    </p>
                  )}
                  {backupReminder.shouldRemind && (
                    <p className="mt-1 text-xs font-medium text-warning-foreground">
                      {backupReminder.reason === 'never'
                        ? 'Рекомендуем сделать первый бэкап прогресса.'
                        : `Прошло ${backupReminder.daysSinceBackup} дн. — пора обновить копию.`}
                    </p>
                  )}
                </div>
                <ShieldAlert
                  className={cn(
                    'h-4 w-4 shrink-0',
                    backupReminder.shouldRemind ? 'text-[var(--warning)]' : 'text-[var(--success)]'
                  )}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  size="lg"
                  onClick={() => void handleExport()}
                  className="pressable min-h-12 rounded-xl text-sm font-semibold"
                >
                  <Download className="h-4 w-4" />
                  Экспорт
                </Button>

                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => fileInputRef.current?.click()}
                  className="pressable min-h-12 rounded-xl text-sm font-semibold"
                >
                  <Upload className="h-4 w-4" />
                  Импорт
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
              </div>

              {statusMessage && (
                <Alert
                  variant={statusMessage.type === 'ok' ? 'success' : 'error'}
                  className="animate-panel-in rounded-xl py-2.5"
                >
                  <AlertDescription
                    className={cn(
                      'text-xs font-medium',
                      statusMessage.type === 'ok'
                        ? 'text-success-foreground'
                        : 'text-destructive-foreground'
                    )}
                  >
                    {statusMessage.text}
                  </AlertDescription>
                </Alert>
              )}
            </CardPanel>
          </Card>

          {/* Reset progress confirmation Dialog (Base UI) */}
          <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
            <DialogTrigger
              render={
                <Button
                  variant="destructive-outline"
                  className="pressable min-h-12 w-full rounded-2xl text-xs font-semibold"
                />
              }
            >
              <Trash2 className="h-4 w-4" />
              Сбросить весь прогресс
            </DialogTrigger>
            <DialogPopup>
              <DialogHeader>
                <DialogTitle>Сбросить весь прогресс?</DialogTitle>
                <DialogDescription>
                  Все интервалы FSRS, история повторений, статистика и активные ошибки будут удалены.
                  Рекомендуем заранее скачать резервную копию JSON.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose render={<Button variant="outline" className="min-h-11 rounded-xl" />}>
                  Отмена
                </DialogClose>
                <Button
                  variant="destructive"
                  onClick={() => void handleResetConfirm()}
                  className="min-h-11 rounded-xl"
                >
                  Сбросить
                </Button>
              </DialogFooter>
            </DialogPopup>
          </Dialog>
        </TabsPanel>
      </Tabs>
    </div>
  );
}
