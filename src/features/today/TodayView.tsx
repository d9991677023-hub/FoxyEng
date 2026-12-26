import { useState } from 'react';
import {
  Flame,
  Play,
  Clock,
  BookOpenCheck,
  Layers,
  ShieldAlert,
  Download,
  Check,
  Loader2,
  PenLine,
  ArrowRightLeft,
  Snowflake,
  RotateCcw,
  Share,
  PlusSquare,
  Compass,
  Bell,
} from 'lucide-react';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardPanel, CardTitle } from '@/components/ui/card';
import { Progress, ProgressTrack, ProgressIndicator } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { HapticOverlay } from '@/components/HapticOverlay';
import { Mascot } from '@/components/Mascot';
import { hapticsService } from '@/core/feedback/hapticsService';
import { detectBrowserIosInstallEligible } from '@/core/pwa/iosInstall';
import { SESSION_LENGTH_PRESETS } from '@/core/session/builder';
import { isTelegramMiniApp } from '@/core/telegram/telegramService';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

export function TodayView() {
  const streak = useAppStore((s) => s.streak);
  const streakStatus = useAppStore((s) => s.streakStatus);
  const dueCardsCount = useAppStore((s) => s.dueCardsCount);
  const newCardsCount = useAppStore((s) => s.newCardsCount);
  const todayCompletedDrills = useAppStore((s) => s.todayCompletedDrills);
  const dailyStats = useAppStore((s) => s.dailyStats);
  const dailyGoal = useAppStore((s) => s.settings.dailyGoal);
  const sessionLength = useAppStore((s) => s.settings.sessionLength);
  const iosInstallDismissed = useAppStore((s) => s.settings.iosInstallDismissed);
  const pushPromptDismissed = useAppStore((s) => s.settings.notifications.pushPromptDismissed);
  const pushCapability = useAppStore((s) => s.pushCapability);
  const isUpdatingPush = useAppStore((s) => s.isUpdatingPush);
  const sessionDraft = useAppStore((s) => s.sessionDraft);
  const grammarNodesCount = useAppStore((s) => s.catalog.grammarNodes.length);
  const lexemesCount = useAppStore((s) => s.catalog.lexemes.length);
  const drillsCount = useAppStore((s) => s.catalog.drills.length);
  const packRegistry = useAppStore((s) => s.packRegistry);
  const activePackIds = useAppStore((s) => s.activePackIds);
  const isSwitchingPacks = useAppStore((s) => s.isSwitchingPacks);
  const backupReminder = useAppStore((s) => s.backupReminder);
  const startSession = useAppStore((s) => s.startSession);
  const resumeSessionDraft = useAppStore((s) => s.resumeSessionDraft);
  const discardSessionDraft = useAppStore((s) => s.discardSessionDraft);
  const dismissIosInstall = useAppStore((s) => s.dismissIosInstall);
  const toggleWebPush = useAppStore((s) => s.toggleWebPush);
  const dismissPushPrompt = useAppStore((s) => s.dismissPushPrompt);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openVerbsTrainer = useAppStore((s) => s.openVerbsTrainer);
  const openWriting = useAppStore((s) => s.openWriting);
  const togglePack = useAppStore((s) => s.togglePack);
  const exportBackup = useAppStore((s) => s.exportBackup);

  const [pushPromptError, setPushPromptError] = useState<string | null>(null);

  const inTelegram = isTelegramMiniApp();
  const goalPct = Math.min(100, Math.round((todayCompletedDrills / Math.max(1, dailyGoal)) * 100));
  const goalReached = todayCompletedDrills >= dailyGoal;
  const preset = SESSION_LENGTH_PRESETS[sessionLength];
  const showIosInstallHint = !inTelegram && detectBrowserIosInstallEligible(iosInstallDismissed);
  const hasCompletedWorkout = dailyStats.some((s) => s.sessionsCompleted > 0);
  const showPushPrompt =
    !inTelegram && pushCapability === 'ready' && hasCompletedWorkout && !pushPromptDismissed;
  const draftStepNumber = sessionDraft ? sessionDraft.currentIndex + 1 : 0;
  const draftTotalSteps = sessionDraft ? sessionDraft.items.length : 0;

  const handleEnablePushFromToday = () => {
    setPushPromptError(null);
    hapticsService.trigger('tap');
    void toggleWebPush(true).then((result) => {
      if (result.ok) {
        hapticsService.trigger('success');
      } else if (result.error) {
        setPushPromptError(result.error);
      }
    });
  };

  return (
    <div className="space-y-4">
      {/* Backup reminder Alert */}
      {backupReminder.shouldRemind && (
        <Alert variant="warning" className="rounded-2xl">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle className="text-xs font-semibold">
            {backupReminder.reason === 'never'
              ? 'Сохрани первую резервную копию'
              : `Бэкап не обновлялся ${backupReminder.daysSinceBackup ?? 7}+ дн.`}
          </AlertTitle>
          <AlertDescription className="text-[11px]">
            Защита прогресса от очистки хранилища iOS Safari.
          </AlertDescription>
          <AlertAction>
            <Button
              size="sm"
              onClick={() => void exportBackup()}
              className="pressable min-h-11 rounded-xl bg-[var(--warning)] px-3.5 text-xs font-semibold text-white border-[var(--warning)] hover:bg-[var(--warning)]/90"
            >
              <Download className="h-3.5 w-3.5" />
              JSON
            </Button>
          </AlertAction>
        </Alert>
      )}

      {/* iOS Safari Install Hint */}
      {showIosInstallHint && (
        <Alert variant="info" className="animate-panel-in rounded-2xl">
          <Share className="h-4 w-4" />
          <AlertTitle className="text-xs font-semibold">
            Установи FoxyEng на экран «Домой»
          </AlertTitle>
          <AlertDescription className="space-y-1.5 text-[11px]">
            <ol className="space-y-1 text-foreground/90">
              <li className="flex items-center gap-1.5">
                <span className="tabular-nums inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--info-soft)] text-[10px] font-bold text-info-foreground">
                  1
                </span>
                <span>
                  Нажми <strong className="font-semibold">«Поделиться»</strong> внизу Safari
                </span>
              </li>
              <li className="flex items-center gap-1.5">
                <span className="tabular-nums inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--info-soft)] text-[10px] font-bold text-info-foreground">
                  2
                </span>
                <span className="inline-flex items-center gap-1">
                  Выбери <PlusSquare className="h-3 w-3 text-info-foreground" />{' '}
                  <strong className="font-semibold">«На экран Домой»</strong>
                </span>
              </li>
            </ol>
            <div className="pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void dismissIosInstall()}
                className="pressable min-h-11 rounded-xl bg-card px-3.5 text-xs font-semibold"
              >
                Понятно, скрыть
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Gentle Web Push prompt after first completed session */}
      {showPushPrompt && (
        <Card className="animate-panel-in rounded-2xl border-[var(--primary-border)] bg-card p-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]">
              <Bell className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-sm font-semibold leading-snug text-foreground">
                Включить напоминания лисички, чтобы не потерять стрик?
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Пришлём мягкий пуш вечером, только если цель дня ещё не закрыта.
              </p>
            </div>
          </div>

          {pushPromptError && (
            <p className="mt-2 text-xs font-medium text-destructive-foreground">
              {pushPromptError}
            </p>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              size="sm"
              disabled={isUpdatingPush}
              onClick={handleEnablePushFromToday}
              className="pressable min-h-11 rounded-xl text-xs font-semibold"
            >
              {isUpdatingPush ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Bell className="h-3.5 w-3.5" />
              )}
              Включить
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={isUpdatingPush}
              onClick={() => {
                hapticsService.trigger('tap');
                void dismissPushPrompt();
              }}
              className="pressable min-h-11 rounded-xl text-xs font-semibold"
            >
              Позже
            </Button>
          </div>
        </Card>
      )}

      {/* Interrupted session recovery card */}
      {sessionDraft && (
        <Card className="animate-panel-in rounded-2xl border-[var(--primary-border)] bg-[var(--primary-soft)]/60 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground">
                Продолжить прерванную сессию
              </div>
              <p className="tabular-nums mt-0.5 text-xs text-muted-foreground">
                Шаг {draftStepNumber} из {draftTotalSteps}
                {sessionDraft.mode === 'mistakes' ? ' • работа над ошибками' : ' • ежедневная сессия'}
              </p>
            </div>
            <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              size="lg"
              onClick={resumeSessionDraft}
              className="pressable min-h-11 rounded-xl text-xs font-semibold"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Продолжить
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                discardSessionDraft();
                startSession();
              }}
              className="pressable min-h-11 rounded-xl bg-card text-xs font-semibold"
            >
              Начать заново
            </Button>
          </div>
        </Card>
      )}

      {/* Editorial Hero Card */}
      <Card className="rounded-3xl p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div>
              <h1 className="text-[26px] font-bold leading-tight tracking-tight text-foreground">
                Сегодня
              </h1>
              <p className="mt-1 text-sm leading-snug text-muted-foreground">
                {goalReached
                  ? 'Цель дня выполнена!'
                  : 'Разминка, правило, дрилл 5 типов и диалог'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant="secondary"
                size="lg"
                className="h-auto gap-1.5 rounded-2xl px-3 py-1.5"
              >
                <Flame className="h-4 w-4 text-primary" strokeWidth={2.2} />
                <span className="tabular-nums text-base font-bold leading-none text-foreground">
                  {streak}
                </span>
                <span className="text-xs font-medium leading-none text-muted-foreground">
                  дн. подряд
                </span>
              </Badge>

              <Badge
                variant={streakStatus.freezeUsedThisWeek ? 'warning' : 'info'}
                size="default"
                className="h-auto gap-1 rounded-2xl px-2.5 py-1 text-[11px] font-semibold"
              >
                <Snowflake className="h-3 w-3" />
                {streakStatus.freezeUsedThisWeek ? 'Заморозка использована' : '1 заморозка'}
              </Badge>
            </div>
          </div>

          <Mascot
            mood={goalReached ? 'celebrate' : 'idle'}
            size="lg"
            alt={goalReached ? 'Foxy празднует выполнение цели дня' : 'Лисичка Foxy'}
          />
        </div>

        {/* Daily goal progress */}
        <Progress value={goalPct} className="mt-5 gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted-foreground">Цель дня</span>
            <span className="tabular-nums font-semibold text-foreground">
              {todayCompletedDrills} / {dailyGoal}
            </span>
          </div>
          <ProgressTrack className="h-2 bg-muted">
            <ProgressIndicator className="rounded-full bg-primary" />
          </ProgressTrack>
        </Progress>

        <Button
          size="xl"
          disabled={isSwitchingPacks || drillsCount === 0}
          onClick={() => {
            hapticsService.trigger('tap');
            startSession();
          }}
          className="pressable mt-5 h-auto min-h-13 w-full whitespace-normal rounded-2xl py-3 text-center text-[15px] font-semibold"
        >
          <Play className="h-4 w-4 fill-current" />
          <span>Начать сессию · ~{preset.shortLabelRu}</span>
          <HapticOverlay disabled={isSwitchingPacks || drillsCount === 0} />
        </Button>
      </Card>

      {/* Compact status strip */}
      <Card className="grid grid-cols-2 divide-x divide-border overflow-hidden rounded-2xl">
        <div className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Clock className="h-3.5 w-3.5 text-primary" />
            К повтору
          </div>
          <div className="tabular-nums mt-1.5 text-2xl font-bold leading-none text-foreground">
            {dueCardsCount}
          </div>
          <p className="tabular-nums mt-1 text-xs text-muted-foreground">
            {dueCardsCount > 0
              ? 'готовы к разминке'
              : newCardsCount > 0
                ? `${newCardsCount} новых к изучению`
                : 'всё повторено'}
          </p>
        </div>

        <div className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Layers className="h-3.5 w-3.5 text-[var(--info)]" />
            В паках
          </div>
          <div className="tabular-nums mt-1.5 text-2xl font-bold leading-none text-foreground">
            {drillsCount}
          </div>
          <p className="tabular-nums mt-1 text-xs text-muted-foreground">
            {grammarNodesCount} тем • {lexemesCount} слов
          </p>
        </div>
      </Card>

      {/* Quick launchers */}
      <section className="grid grid-cols-2 gap-2.5">
        <Card
          render={<button type="button" onClick={openVerbsTrainer} />}
          className="pressable hover-lift min-h-22 cursor-pointer items-start justify-between rounded-2xl p-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--info-soft)] text-info-foreground">
            <ArrowRightLeft className="h-4 w-4" />
          </span>
          <div className="mt-2.5">
            <div className="text-sm font-semibold leading-tight text-foreground">
              Глаголы V1–V3
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">3 мин • 4 паттерна</div>
          </div>
        </Card>

        <Card
          render={<button type="button" onClick={() => openWriting()} />}
          className="pressable hover-lift min-h-22 cursor-pointer items-start justify-between rounded-2xl p-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--success-soft)] text-success-foreground">
            <PenLine className="h-4 w-4" />
          </span>
          <div className="mt-2.5">
            <div className="text-sm font-semibold leading-tight text-foreground">
              Свободное письмо
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">3–5 предложений</div>
          </div>
        </Card>
      </section>

      {/* Content packs switcher */}
      <Card className="overflow-hidden rounded-2xl">
        <CardHeader className="flex flex-row items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <CardTitle className="text-sm font-semibold">Активные паки</CardTitle>
            {isSwitchingPacks ? (
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
            ) : (
              <span className="tabular-nums text-xs text-muted-foreground">
                {activePackIds.length}/{packRegistry.length}
              </span>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => useAppStore.getState().openPlacement('welcome')}
            className="pressable min-h-11 rounded-xl px-2.5 text-xs font-semibold text-[var(--primary-soft-foreground)]"
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Тест уровня</span>
          </Button>
        </CardHeader>
        <Separator />
        <div className="divide-y divide-border">
          {packRegistry.map((pack) => {
            const active = activePackIds.includes(pack.packId);
            const isLastActive = active && activePackIds.length === 1;
            return (
              <button
                key={pack.packId}
                type="button"
                disabled={isSwitchingPacks || isLastActive}
                onClick={() => void togglePack(pack.packId)}
                className={cn(
                  'pressable flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-75',
                  active ? 'bg-[var(--primary-soft)]/50' : 'hover:bg-muted/60'
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{pack.title}</span>
                    <Badge variant="secondary" size="sm" className="font-semibold">
                      {pack.level}
                    </Badge>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {pack.topicsPreview.join(' • ')}
                  </p>
                </div>
                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-colors duration-150',
                    active
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-[var(--border-strong)] bg-card'
                  )}
                >
                  {active && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Session roadmap */}
      <Card className="rounded-2xl">
        <CardHeader className="flex flex-row items-center justify-between gap-2 px-4 pb-1 pt-3">
          <CardTitle className="text-sm font-semibold">Как строится сессия</CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActiveTab('grammar')}
            className="pressable min-h-11 rounded-xl px-2.5 text-xs font-semibold text-[var(--primary-soft-foreground)]"
          >
            <BookOpenCheck className="h-4 w-4" />
            Правила
          </Button>
        </CardHeader>
        <CardPanel className="px-4 pb-4 pt-1">
          <ol className="divide-y divide-border text-sm">
            {[
              { step: '1', title: 'FSRS-разминка', desc: 'Короткое повторение просроченных тем и слов' },
              { step: '2', title: 'Микро-правило', desc: 'Контраст двух конструкций на одном экране' },
              { step: '3', title: 'Активный дрилл', desc: 'Выбор, трансформация, сборка, ошибка, перевод' },
              { step: '4', title: 'Повтор в хвосте', desc: 'Промахи возвращаются до конца сессии' },
              { step: '5', title: 'Мини-диалог', desc: 'Закрепление в живой переписке' },
            ].map((item) => (
              <li key={item.step} className="flex items-center gap-3 py-2.5 first:pt-1 last:pb-0">
                <span className="tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                  {item.step}
                </span>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold leading-tight text-foreground">
                    {item.title}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{item.desc}</div>
                </div>
              </li>
            ))}
          </ol>
        </CardPanel>
      </Card>
    </div>
  );
}
