import { useState } from 'react';
import {
  Bell,
  BellOff,
  CalendarPlus,
  ChevronDown,
  Loader2,
  PlusSquare,
  Send,
  Share,
  Smartphone,
  Sparkles,
  Vibrate,
  Volume2,
} from 'lucide-react';
import { HapticOverlay } from '@/components/HapticOverlay';
import { Mascot } from '@/components/Mascot';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardPanel } from '@/components/ui/card';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { hapticsService } from '@/core/feedback/hapticsService';
import { getNotificationPreview, type NagLevel } from '@/core/notifications/escalation';
import { generateDailyReminderIcs, triggerIcsDownload } from '@/core/notifications/icsCalendar';
import { isTelegramBotConfigured } from '@/core/telegram/botSync';
import { isTelegramMiniApp } from '@/core/telegram/telegramService';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

const NAG_LEVEL_OPTIONS: ReadonlyArray<{
  id: NagLevel;
  label: string;
  caption: string;
}> = [
  { id: 'gentle', label: 'Мягкий', caption: '1 пуш вечером' },
  { id: 'duolingo', label: 'Как Duolingo', caption: '3 ступени' },
  { id: 'drama', label: 'Драма', caption: '4 ступени' },
];

export function NotificationsSection() {
  const settings = useAppStore((s) => s.settings);
  const pushCapability = useAppStore((s) => s.pushCapability);
  const isUpdatingPush = useAppStore((s) => s.isUpdatingPush);
  const streak = useAppStore((s) => s.streak);
  const dueCardsCount = useAppStore((s) => s.dueCardsCount);
  const grammarNodes = useAppStore((s) => s.catalog.grammarNodes);
  const activeMistakes = useAppStore((s) => s.activeMistakes);
  const drillById = useAppStore((s) => s.catalog.drillById);
  const toggleWebPush = useAppStore((s) => s.toggleWebPush);
  const toggleBotNotifications = useAppStore((s) => s.toggleBotNotifications);
  const updateNotificationPreferences = useAppStore((s) => s.updateNotificationPreferences);
  const sendTestPushNotification = useAppStore((s) => s.sendTestPushNotification);
  const sendTelegramTestNotification = useAppStore((s) => s.sendTelegramTestNotification);
  const setHapticsEnabled = useAppStore((s) => s.setHapticsEnabled);
  const setUiSoundsEnabled = useAppStore((s) => s.setUiSoundsEnabled);

  const [icsOpen, setIcsOpen] = useState(false);
  const [pushMessage, setPushMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [feedbackTested, setFeedbackTested] = useState(false);

  const inTelegram = isTelegramMiniApp();
  const tgBotConfigured = isTelegramBotConfigured();
  const { notifications } = settings;
  const isPushActive = pushCapability === 'subscribed' && notifications.pushEnabled;
  const isTelegramActive = inTelegram && notifications.botNotificationsEnabled;
  const showScheduleSettings = inTelegram ? isTelegramActive : isPushActive;
  const isSwitchDisabled =
    isUpdatingPush ||
    pushCapability === 'unconfigured' ||
    pushCapability === 'ios_needs_install' ||
    pushCapability === 'unsupported' ||
    pushCapability === 'denied';

  // Подбираем актуальную слабую тему из активных ошибок для живого превью пуша
  const firstMistakeDrill = activeMistakes[0] ? drillById.get(activeMistakes[0].drillId) : undefined;
  const previewWeakTopic =
    (firstMistakeDrill
      ? grammarNodes.find((n) => n.id === firstMistakeDrill.grammarNodeId)?.title
      : null) ??
    grammarNodes[0]?.title ??
    null;

  const preview = getNotificationPreview(notifications.nagLevel, notifications.reminderTime, {
    streak: Math.max(streak, 3),
    dueCount: Math.max(dueCardsCount, 5),
    weakTopic: previewWeakTopic,
  });

  const statusBadge = inTelegram
    ? notifications.botNotificationsEnabled
      ? { label: 'Активны', variant: 'success' as const }
      : { label: 'На паузе', variant: 'secondary' as const }
    : isPushActive
      ? { label: 'Активны', variant: 'success' as const }
      : pushCapability === 'denied'
        ? { label: 'Отключены в системе', variant: 'error' as const }
        : { label: 'Выключены', variant: 'secondary' as const };

  const handleTogglePush = (checked: boolean) => {
    setPushMessage(null);
    hapticsService.trigger('tap');
    void toggleWebPush(checked).then((result) => {
      if (checked) {
        if (result.ok) {
          hapticsService.trigger('success');
          setPushMessage({
            type: 'ok',
            text: 'Напоминания лисички включены! Можно сразу проверить доставку тестовым пушем.',
          });
        } else {
          setPushMessage({
            type: 'err',
            text: result.error ?? 'Не удалось включить push-уведомления.',
          });
        }
      } else {
        setPushMessage({
          type: 'ok',
          text: 'Push-напоминания отключены на этом устройстве.',
        });
      }
    });
  };

  const handleToggleBotNotifications = (checked: boolean) => {
    setPushMessage(null);
    hapticsService.trigger(checked ? 'success' : 'tap');
    void toggleBotNotifications(checked);
  };

  const handleSendTestPush = async () => {
    hapticsService.trigger('tap');
    setIsSendingTest(true);
    setPushMessage(null);
    try {
      const res = inTelegram
        ? await sendTelegramTestNotification()
        : await sendTestPushNotification();
      if (res.ok) {
        hapticsService.trigger('success');
        setPushMessage({
          type: 'ok',
          text: inTelegram
            ? 'Тестовое напоминание отправлено в чат с ботом!'
            : 'Тестовый пуш отправлен! Заблокируй экран или проверь шторку уведомлений.',
        });
      } else {
        setPushMessage({
          type: 'err',
          text: res.error ?? 'Не удалось отправить тестовое напоминание.',
        });
      }
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleDownloadIcs = () => {
    hapticsService.trigger('tap');
    const ics = generateDailyReminderIcs({
      reminderTime: notifications.reminderTime,
    });
    triggerIcsDownload(ics);
  };

  const handleTestFeedback = () => {
    hapticsService.testFeedback();
    setFeedbackTested(true);
    window.setTimeout(() => setFeedbackTested(false), 1800);
  };

  return (
    <Card className="rounded-2xl">
      <CardPanel className="space-y-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Напоминания и вибрация</h2>
          </div>
          <Badge variant={statusBadge.variant} className="rounded-full px-2.5 text-[11px] font-semibold">
            {statusBadge.label}
          </Badge>
        </div>

        {/* Главный переключатель: в Telegram — напоминания бота в чат, в браузере/PWA — Web Push */}
        {inTelegram ? (
          <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-foreground">
                Напоминания от бота в чат
              </div>
              <div className="text-xs text-muted-foreground">
                Сообщения от лисички в чате Telegram, если цель дня ещё не закрыта.
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Switch
                checked={notifications.botNotificationsEnabled}
                onCheckedChange={handleToggleBotNotifications}
              />
            </div>
          </label>
        ) : (
          <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-foreground">
                Напоминания лисички (Push)
              </div>
              <div className="text-xs text-muted-foreground">
                Тихие нативные уведомления в стиле Duolingo, если цель дня ещё не закрыта.
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {isUpdatingPush && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
              <Switch
                checked={isPushActive}
                disabled={isSwitchDisabled}
                onCheckedChange={handleTogglePush}
              />
            </div>
          </label>
        )}

        {/* Контекстные подсказки по статусу getPushCapability() (только вне Telegram) */}
        {!inTelegram && pushCapability === 'ios_needs_install' && (
          <Alert variant="info" className="rounded-xl">
            <Smartphone className="h-4 w-4" />
            <AlertTitle className="text-xs font-semibold">
              Установи FoxyEng на экран «Домой» для Push на iPhone
            </AlertTitle>
            <AlertDescription className="space-y-1.5 text-xs">
              <ol className="space-y-1 text-foreground/90">
                <li className="flex items-center gap-1.5">
                  <span className="tabular-nums inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--info-soft)] text-[10px] font-bold text-info-foreground">
                    1
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    Нажми <Share className="h-3 w-3 text-info-foreground" />{' '}
                    <strong className="font-semibold">«Поделиться»</strong> внизу Safari.
                  </span>
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="tabular-nums inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--info-soft)] text-[10px] font-bold text-info-foreground">
                    2
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    Выбери <PlusSquare className="h-3 w-3 text-info-foreground" />{' '}
                    <strong className="font-semibold">«На экран Домой»</strong> и открой ярлык.
                  </span>
                </li>
              </ol>
              <p className="text-[11px] text-muted-foreground">
                На iOS 16.4+ пуши работают только с ярлыка на экране «Домой», используют системный
                звук и автоматически дублируются на Apple Watch.
              </p>
            </AlertDescription>
          </Alert>
        )}

        {!inTelegram && pushCapability === 'denied' && (
          <Alert variant="warning" className="rounded-xl">
            <BellOff className="h-4 w-4" />
            <AlertTitle className="text-xs font-semibold">
              Уведомления заблокированы в системе
            </AlertTitle>
            <AlertDescription className="text-xs leading-relaxed">
              Чтобы вернуть напоминания на iPhone, открой{' '}
              <strong className="font-semibold text-foreground">
                Настройки iPhone → Уведомления → FoxyEng
              </strong>{' '}
              и включи «Допуск уведомлений», затем перезапусти приложение.
            </AlertDescription>
          </Alert>
        )}

        {!inTelegram && pushCapability === 'unconfigured' && (
          <Alert variant="default" className="rounded-xl">
            <Bell className="h-4 w-4" />
            <AlertTitle className="text-xs font-semibold">
              Push-сервер ещё не подключён в этой сборке
            </AlertTitle>
            <AlertDescription className="min-w-0 space-y-2 text-xs">
              <p>
                Приложение полностью работает офлайн. Пока можно добавить ежедневное напоминание
                через системный Календарь (.ics).
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  hapticsService.trigger('tap');
                  setIcsOpen(true);
                }}
                className="pressable h-auto min-h-11 w-full whitespace-normal rounded-xl px-3 py-2 text-center text-xs font-semibold leading-snug"
              >
                <CalendarPlus className="h-3.5 w-3.5 shrink-0" />
                <span>Открыть Календарь (.ics)</span>
                <HapticOverlay />
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {!inTelegram && pushCapability === 'unsupported' && (
          <Alert variant="default" className="rounded-xl">
            <BellOff className="h-4 w-4" />
            <AlertTitle className="text-xs font-semibold">
              Web Push не поддерживается этим браузером
            </AlertTitle>
            <AlertDescription className="text-xs">
              Воспользуйся альтернативой ниже — ежедневным событием в Календаре (.ics).
            </AlertDescription>
          </Alert>
        )}

        {inTelegram && !tgBotConfigured && (
          <Alert variant="default" className="rounded-xl">
            <Bell className="h-4 w-4" />
            <AlertTitle className="text-xs font-semibold">
              Синхронизация с ботом не подключена в этой сборке
            </AlertTitle>
            <AlertDescription className="text-xs">
              Все тренировки и прогресс работают локально и через облако Telegram.
            </AlertDescription>
          </Alert>
        )}

        {pushMessage && (
          <Alert
            variant={pushMessage.type === 'ok' ? 'success' : 'error'}
            className="animate-panel-in rounded-xl py-2.5"
          >
            <AlertDescription
              className={cn(
                'text-xs font-medium',
                pushMessage.type === 'ok'
                  ? 'text-success-foreground'
                  : 'text-destructive-foreground'
              )}
            >
              {pushMessage.text}
            </AlertDescription>
          </Alert>
        )}

        {/* Настройки расписания, режима и живое превью (когда Push или бот активен) */}
        {showScheduleSettings && (
          <div className="animate-panel-in space-y-3.5 pt-1">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">Режим настойчивости</span>
                <span className="tabular-nums text-[11px] text-muted-foreground">
                  {preview.scheduleSummary}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {NAG_LEVEL_OPTIONS.map((opt) => {
                  const active = notifications.nagLevel === opt.id;
                  return (
                    <Button
                      key={opt.id}
                      type="button"
                      variant="outline"
                      onClick={() => {
                        hapticsService.trigger('tap');
                        void updateNotificationPreferences({ nagLevel: opt.id });
                      }}
                      className={cn(
                        'pressable flex h-auto min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-2 text-center',
                        active &&
                          'border-primary bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)] hover:bg-[var(--primary-soft)] dark:border-primary dark:bg-[var(--primary-soft)] dark:hover:bg-[var(--primary-soft)]'
                      )}
                    >
                      <span className="text-xs font-semibold leading-tight">{opt.label}</span>
                      <span className="text-[11px] font-normal leading-tight opacity-80">
                        {opt.caption}
                      </span>
                      <HapticOverlay />
                    </Button>
                  );
                })}
              </div>
            </div>

            {/* Живое превью пуша с <Mascot /> */}
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-muted/40 p-3">
              <Mascot
                mood={preview.mascotMood}
                size="sm"
                alt="Превью напоминания лисички Foxy"
                className="h-12 max-w-12"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-foreground">
                    {preview.title}
                  </span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">сейчас</span>
                </div>
                <p className="text-xs leading-snug text-muted-foreground">{preview.body}</p>
              </div>
            </div>

            {/* Время напоминания и тихие часы */}
            <div className="grid grid-cols-3 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">Напоминание</span>
                <Input
                  type="time"
                  value={notifications.reminderTime}
                  onChange={(e) => {
                    if (e.target.value) {
                      void updateNotificationPreferences({ reminderTime: e.target.value });
                    }
                  }}
                  className="rounded-xl bg-background [&_input]:min-h-11 [&_input]:text-xs [&_input]:tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">Тихо с</span>
                <Input
                  type="time"
                  value={notifications.quietHoursStart}
                  onChange={(e) => {
                    if (e.target.value) {
                      void updateNotificationPreferences({ quietHoursStart: e.target.value });
                    }
                  }}
                  className="rounded-xl bg-background [&_input]:min-h-11 [&_input]:text-xs [&_input]:tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">Тихо до</span>
                <Input
                  type="time"
                  value={notifications.quietHoursEnd}
                  onChange={(e) => {
                    if (e.target.value) {
                      void updateNotificationPreferences({ quietHoursEnd: e.target.value });
                    }
                  }}
                  className="rounded-xl bg-background [&_input]:min-h-11 [&_input]:text-xs [&_input]:tabular-nums"
                />
              </label>
            </div>

            {(!inTelegram || tgBotConfigured) && (
              <Button
                type="button"
                variant="secondary"
                disabled={isSendingTest}
                onClick={() => void handleSendTestPush()}
                className="pressable min-h-11 w-full rounded-xl text-xs font-semibold"
              >
                {isSendingTest ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {inTelegram ? 'Прислать тестовое напоминание в чат' : 'Отправить тестовый пуш'}
                <HapticOverlay disabled={isSendingTest} />
              </Button>
            )}
          </div>
        )}

        <Separator />

        {/* Вибрация (Haptics) и Звуки интерфейса */}
        <div className="space-y-2.5">
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Vibrate className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div>
                <div className="text-xs font-semibold text-foreground">Вибрация (Haptics)</div>
                <div className="text-[11px] text-muted-foreground">
                  Тактильный отклик на нажатия и ответы (Android и iOS Taptic Engine).
                </div>
              </div>
            </div>
            <Switch
              checked={settings.hapticsEnabled}
              onCheckedChange={(checked) => {
                void setHapticsEnabled(checked);
                if (checked) hapticsService.trigger('tap');
              }}
            />
          </label>

          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Volume2 className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div>
                <div className="text-xs font-semibold text-foreground">Звуки интерфейса</div>
                <div className="text-[11px] text-muted-foreground">
                  Мягкие короткие сигналы при верном ответе и ошибке.
                </div>
              </div>
            </div>
            <Switch
              checked={settings.uiSoundsEnabled}
              onCheckedChange={(checked) => {
                void setUiSoundsEnabled(checked);
                if (checked) hapticsService.trigger('tap');
              }}
            />
          </label>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleTestFeedback}
            className="pressable min-h-11 w-full rounded-xl text-xs font-semibold"
          >
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            {feedbackTested ? 'Отклик воспроизведён!' : 'Проверить отклик'}
            <HapticOverlay />
          </Button>
        </div>

        <Separator />

        {/* Компактный Collapsible с .ics-фоллбэком */}
        <Collapsible open={icsOpen} onOpenChange={setIcsOpen}>
          <CollapsibleTrigger
            render={
              <button
                type="button"
                className="pressable flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            }
          >
            <span className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              <CalendarPlus className="h-4 w-4 text-primary" />
              Альтернатива: напоминания через Календарь (.ics)
            </span>
            <ChevronDown
              className={cn(
                'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
                icsOpen && 'rotate-180'
              )}
            />
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <div className="space-y-3 pt-3">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Полностью офлайн-способ: скачай файл <code className="text-[11px]">.ics</code> и
                импортируй его в Apple Календарь или Google Календарь — ежедневное событие сработает
                даже без интернета.
              </p>
              <div className="flex items-end gap-2">
                <label className="block flex-1 space-y-1">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Время в календаре
                  </span>
                  <Input
                    type="time"
                    value={notifications.reminderTime}
                    onChange={(e) => {
                      if (e.target.value) {
                        void updateNotificationPreferences({ reminderTime: e.target.value });
                      }
                    }}
                    className="rounded-xl bg-background [&_input]:min-h-11 [&_input]:text-xs [&_input]:tabular-nums"
                  />
                </label>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleDownloadIcs}
                  className="pressable min-h-11 rounded-xl px-4 text-xs font-semibold"
                >
                  <CalendarPlus className="h-4 w-4" />
                  Скачать .ics
                </Button>
              </div>
            </div>
          </CollapsiblePanel>
        </Collapsible>
      </CardPanel>
    </Card>
  );
}
