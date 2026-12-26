import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Lightbulb,
  X,
  ArrowRight,
  RotateCcw,
  Info,
  BookOpen,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
} from '@/components/ui/dialog';
import { Progress, ProgressIndicator, ProgressTrack } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetHeader, SheetPanel, SheetPopup, SheetTitle } from '@/components/ui/sheet';
import { HapticOverlay } from '@/components/HapticOverlay';
import { Mascot } from '@/components/Mascot';
import { cn } from '@/lib/utils';
import type { DrillTemplate, DrillType } from '@/content/schemas';
import { audioService } from '@/core/audio/audioService';
import { hapticsService } from '@/core/feedback/hapticsService';
import { resolveErrorSpottingSentence } from '@/core/evaluator/checker';
import {
  formatIntervalRu,
  RATING_LABELS_RU,
  REVIEW_RATINGS,
  type ReviewRating,
} from '@/core/fsrs/scheduler';
import { bindTelegramBackButton } from '@/core/telegram/telegramService';
import { SpeakButton } from '@/features/audio/SpeakButton';
import { GrammarRuleCard } from '@/features/grammar/GrammarView';
import { useAppStore } from '@/store/useAppStore';
import { DialogueStep } from './DialogueStep';
import { DiffPreview, DrillRenderer, type HotkeyCommand } from './DrillRenderers';
import { useSessionHotkeys } from './useSessionHotkeys';

const STAGE_LABELS = {
  warmup: 'FSRS-разминка',
  micro_rule: 'Микро-правило',
  drill: 'Активный дрилл',
  retry: 'Повтор ошибки',
  dialogue: 'Мини-диалог',
} as const;

const DRILL_TYPE_LABELS: Record<DrillType, string> = {
  contrast_cloze: 'Контрастный выбор',
  morph_drill: 'Трансформация',
  tile_builder: 'Сборка фразы',
  error_spotting: 'Поиск ошибки',
  micro_translate: 'Перевод RU → EN',
};

const RATING_ACTIVE_CLASSES: Readonly<Record<ReviewRating, string>> = {
  again:
    'border-destructive bg-destructive text-[var(--destructive-solid-fg)] hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90',
  hard: 'border-[var(--warning)] bg-[var(--warning)] text-[var(--warning-solid-fg)] hover:bg-[var(--warning)]/90 dark:bg-[var(--warning)] dark:hover:bg-[var(--warning)]/90',
  good: 'border-[var(--success)] bg-[var(--success)] text-[var(--success-solid-fg)] hover:bg-[var(--success)]/90 dark:bg-[var(--success)] dark:hover:bg-[var(--success)]/90',
  easy: 'border-[var(--info)] bg-[var(--info)] text-white hover:bg-[var(--info)]/90 dark:bg-[var(--info)] dark:text-[#071929] dark:hover:bg-[var(--info)]/90',
};

function getSpeakableText(drill: DrillTemplate): string {
  switch (drill.type) {
    case 'contrast_cloze': {
      const correctOpt = drill.options.find((o) => o.isCorrect);
      return `${drill.sentenceBefore} ${correctOpt?.text ?? ''} ${drill.sentenceAfter}`
        .replace(/\s+/g, ' ')
        .trim();
    }
    case 'morph_drill':
    case 'micro_translate':
      return drill.canonicalAnswer;
    case 'tile_builder':
      return drill.correctSequence.join(' ');
    case 'error_spotting':
      return resolveErrorSpottingSentence(drill);
  }
}

export function SessionView() {
  const session = useAppStore((s) => s.session);
  const grammarById = useAppStore((s) => s.catalog.grammarById);
  const drillById = useAppStore((s) => s.catalog.drillById);
  const activeMistakes = useAppStore((s) => s.activeMistakes);
  const audioAccent = useAppStore((s) => s.settings.audioAccent);
  const audioRate = useAppStore((s) => s.settings.audioRate);
  const revealHint = useAppStore((s) => s.revealHint);
  const submitDrillAnswer = useAppStore((s) => s.submitDrillAnswer);
  const selectPendingRating = useAppStore((s) => s.selectPendingRating);
  const completeDialogueStep = useAppStore((s) => s.completeDialogueStep);
  const nextSessionStep = useAppStore((s) => s.nextSessionStep);
  const exitSession = useAppStore((s) => s.exitSession);
  const startSession = useAppStore((s) => s.startSession);
  const startMistakesSession = useAppStore((s) => s.startMistakesSession);
  const startGrammarTopicSession = useAppStore((s) => s.startGrammarTopicSession);

  const [hotkeyCommand, setHotkeyCommand] = useState<HotkeyCommand | null>(null);
  const [ruleSheetOpen, setRuleSheetOpen] = useState(false);
  const [exitDialogOpen, setExitDialogOpen] = useState(false);

  const currentItem = session && !session.completed ? session.items[session.currentIndex] : undefined;
  const isMicroRule = currentItem?.stage === 'micro_rule';
  const isDialogue = currentItem?.stage === 'dialogue';
  const hasResult = Boolean(session?.lastResult);
  const currentDrillGrammarNode =
    currentItem && currentItem.stage !== 'micro_rule' && currentItem.stage !== 'dialogue'
      ? grammarById.get(currentItem.drill.grammarNodeId) ?? null
      : null;

  useEffect(() => {
    setHotkeyCommand(null);
    setRuleSheetOpen(false);
  }, [currentItem?.uid]);

  const handleOpenRuleSheet = useCallback(() => {
    if (!hasResult) {
      revealHint();
    }
    setRuleSheetOpen(true);
  }, [hasResult, revealHint]);

  const handleRequestExit = useCallback(() => {
    if (!session) return;
    const isFreshStart =
      session.currentIndex === 0 &&
      !session.lastResult &&
      session.correctCount === 0 &&
      session.mistakeCount === 0;
    if (isFreshStart) {
      void exitSession({ keepDraft: false });
      return;
    }
    setExitDialogOpen(true);
  }, [session, exitSession]);

  const handleTelegramBack = useCallback(() => {
    if (ruleSheetOpen) {
      setRuleSheetOpen(false);
      return;
    }
    if (exitDialogOpen) {
      setExitDialogOpen(false);
      return;
    }
    if (session?.completed) {
      void exitSession();
      return;
    }
    handleRequestExit();
  }, [ruleSheetOpen, exitDialogOpen, session?.completed, exitSession, handleRequestExit]);

  useEffect(() => {
    return bindTelegramBackButton(true, handleTelegramBack);
  }, [handleTelegramBack]);

  const handleReplayAudio = useCallback(() => {
    if (!currentItem || currentItem.stage === 'micro_rule' || currentItem.stage === 'dialogue') {
      return;
    }
    if (!audioService.isSupported()) return;
    // До проверки ответа не озвучиваем правильный вариант (разрешена только исходная фраза в morph_drill)
    if (!session?.lastResult && currentItem.drill.type !== 'morph_drill') {
      return;
    }
    const text = session?.lastResult
      ? getSpeakableText(currentItem.drill)
      : currentItem.drill.type === 'morph_drill'
        ? currentItem.drill.sourceSentence
        : '';
    if (!text) return;
    audioService.speak(text, {
      accent: audioAccent,
      rate: audioRate,
      audioKey: session?.lastResult ? `drill-${currentItem.drill.id}` : undefined,
    });
  }, [currentItem, session?.lastResult, audioAccent, audioRate]);

  const handleSelectOptionNumber = useCallback((num: number) => {
    setHotkeyCommand({ seq: Date.now() + Math.random(), kind: 'select_option', optionNumber: num });
  }, []);

  const handleSelectRatingNumber = useCallback(
    (num: number) => {
      const rating = REVIEW_RATINGS[num - 1];
      if (rating) {
        selectPendingRating(rating);
      }
    },
    [selectPendingRating]
  );

  const handleCheckOrAdvance = useCallback(() => {
    if (!session || session.completed) return;
    if (isMicroRule || hasResult) {
      void nextSessionStep();
    } else {
      setHotkeyCommand({ seq: Date.now() + Math.random(), kind: 'submit' });
    }
  }, [session, isMicroRule, hasResult, nextSessionStep]);

  const handleRevealHint = useCallback(() => {
    if (
      !currentItem ||
      currentItem.stage === 'micro_rule' ||
      currentItem.stage === 'dialogue' ||
      !currentItem.drill.hintRu
    ) {
      return;
    }
    revealHint();
  }, [currentItem, revealHint]);

  useSessionHotkeys({
    enabled: Boolean(session && !session.completed && !isDialogue && !ruleSheetOpen && !exitDialogOpen),
    hasResult,
    isMicroRule,
    onSelectOptionNumber: handleSelectOptionNumber,
    onSelectRatingNumber: handleSelectRatingNumber,
    onCheckOrAdvance: handleCheckOrAdvance,
    onReplayAudio: handleReplayAudio,
    onRevealHint: handleRevealHint,
  });

  if (!session) return null;

  if (session.completed) {
    const totalAttempts = session.correctCount + session.mistakeCount;
    const accuracy =
      totalAttempts > 0 ? Math.round((session.correctCount / totalAttempts) * 100) : 100;
    const remainingMistakesCount = activeMistakes.filter((m) => drillById.has(m.drillId)).length;
    const canReplay = session.mode !== 'mistakes' || remainingMistakesCount > 0;

    return (
      <div className="animate-panel-in flex flex-1 flex-col items-center justify-center px-2 py-8 text-center">
        <Mascot mood="celebrate" size="lg" alt="Foxy празднует завершение сессии" />
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground">
          {session.mode === 'mistakes' ? 'Работа над ошибками завершена' : 'Сессия завершена'}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          FSRS обновил интервалы по темам и глаголам.
        </p>

        <Card className="mt-6 grid w-full grid-cols-3 divide-x divide-border overflow-hidden rounded-2xl">
          <div className="p-4">
            <div className="tabular-nums text-2xl font-bold text-success-foreground">
              {session.correctCount}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">верно</div>
          </div>
          <div className="p-4">
            <div className="tabular-nums text-2xl font-bold text-destructive-foreground">
              {session.mistakeCount}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">ошибок</div>
          </div>
          <div className="p-4">
            <div className="tabular-nums text-2xl font-bold text-foreground">{accuracy}%</div>
            <div className="mt-0.5 text-xs text-muted-foreground">точность</div>
          </div>
        </Card>

        <div className="mt-7 flex w-full flex-col gap-2.5 pb-safe">
          <Button
            size="xl"
            onClick={() => void exitSession()}
            className="pressable min-h-13 w-full rounded-2xl text-[15px] font-semibold"
          >
            На главный экран
          </Button>
          {canReplay && (
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                if (session.mode === 'mistakes') {
                  startMistakesSession();
                } else if (session.topicGrammarNodeId) {
                  startGrammarTopicSession(session.topicGrammarNodeId);
                } else {
                  startSession();
                }
              }}
              className="pressable min-h-12 w-full rounded-2xl text-sm font-semibold"
            >
              <RotateCcw className="h-4 w-4" />
              Пройти ещё раз
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (!currentItem) return null;

  const progressPct = Math.min(100, Math.round(((session.currentIndex + 1) / Math.max(1, session.items.length)) * 100));
  const selectedRating = session.selectedRating ?? session.pendingDefaultRating ?? 'good';
  const previewNow = session.pendingCheckedAt ? new Date(session.pendingCheckedAt) : new Date();
  const activeIntervalText = session.pendingIntervalPreview
    ? formatIntervalRu(session.pendingIntervalPreview[selectedRating], previewNow)
    : null;

  const progressIndicatorClass =
    session.mode === 'mistakes'
      ? 'bg-destructive'
      : currentItem.stage === 'dialogue'
        ? 'bg-[var(--info)]'
        : 'bg-primary';

  return (
    <div className="flex flex-1 flex-col">
      {/* Top session bar */}
      <header className="flex items-center gap-3 pb-4">
        <Button
          variant="outline"
          size="icon-xl"
          onClick={handleRequestExit}
          aria-label="Выйти из сессии"
          className="pressable shrink-0 rounded-xl"
        >
          <X className="h-5 w-5" />
        </Button>

        <Progress value={progressPct} className="min-w-0 flex-1 gap-1.5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
            <span className="truncate">
              {session.mode === 'mistakes' ? 'Работа над ошибками' : STAGE_LABELS[currentItem.stage]}
            </span>
            <span className="tabular-nums shrink-0">
              {session.currentIndex + 1} / {session.items.length}
            </span>
          </div>
          <ProgressTrack className="h-2 bg-muted">
            <ProgressIndicator className={cn('rounded-full', progressIndicatorClass)} />
          </ProgressTrack>
        </Progress>
      </header>

      {/* Micro-rule stage */}
      {currentItem.stage === 'micro_rule' ? (
        <div key={currentItem.uid} className="animate-item-in flex flex-1 flex-col gap-5">
          <div className="flex-1">
            <GrammarRuleCard node={currentItem.grammarNode} defaultMode="auto" />
          </div>
          <div className="sticky bottom-0 -mx-4 mt-auto border-t border-border bg-background/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe sm:-mx-6 sm:px-6">
            <Button
              size="xl"
              onClick={() => void nextSessionStep()}
              className="pressable min-h-13 w-full rounded-2xl text-[15px] font-semibold"
            >
              <span>Понятно, к упражнениям</span>
              <ArrowRight className="h-4 w-4" />
              <kbd className="hidden rounded border border-current/30 bg-black/10 px-1.5 py-0.5 font-sans text-[10px] font-semibold sm:inline-flex">
                Enter
              </kbd>
            </Button>
          </div>
        </div>
      ) : currentItem.stage === 'dialogue' ? (
        <DialogueStep
          key={currentItem.uid}
          dialogue={currentItem.dialogue}
          isCommitting={session.isCommittingStep}
          onComplete={() => void completeDialogueStep(currentItem.dialogue, false)}
          onSkip={() => void completeDialogueStep(currentItem.dialogue, true)}
        />
      ) : (
        <div key={currentItem.uid} className="animate-item-in flex flex-1 flex-col">
          {/* Prompt zone */}
          <div className="flex-1 space-y-5 pb-6">
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={currentItem.stage === 'retry' ? 'error' : 'secondary'}
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  >
                    {DRILL_TYPE_LABELS[currentItem.drill.type]}
                  </Badge>
                  {currentItem.isRetry && (
                    <Badge
                      variant="warning"
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    >
                      Повтор из хвоста
                    </Badge>
                  )}
                </div>

                {currentDrillGrammarNode && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleOpenRuleSheet}
                    className="pressable -my-2 -mr-2 min-h-11 rounded-xl px-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-primary" />
                    Правило
                  </Button>
                )}
              </div>

              <h2 className="text-xl font-bold leading-snug tracking-tight text-foreground">
                {currentItem.drill.promptRu}
              </h2>

              {currentItem.drill.hintRu && !session.lastResult && (
                <Collapsible
                  open={session.hintVisible}
                  onOpenChange={(open) => {
                    if (open && !session.hintVisible) revealHint();
                  }}
                >
                  {!session.hintVisible && (
                    <CollapsibleTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="sm"
                          className="pressable -ml-2 min-h-11 rounded-xl px-2.5 text-xs font-semibold text-warning-foreground"
                        />
                      }
                    >
                      <Lightbulb className="h-4 w-4 text-[var(--warning)]" />
                      <span>Показать подсказку</span>
                      <kbd className="hidden rounded border border-[var(--warning-border)] bg-[var(--warning-soft)] px-1.5 py-0.5 font-sans text-[10px] font-semibold sm:inline-flex">
                        H
                      </kbd>
                    </CollapsibleTrigger>
                  )}
                  <CollapsiblePanel>
                    <div className="flex items-start gap-2 rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3.5 py-2.5 text-xs leading-relaxed text-warning-foreground">
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
                      <span>{currentItem.drill.hintRu}</span>
                    </div>
                  </CollapsiblePanel>
                </Collapsible>
              )}
            </div>

            <DrillRenderer
              drill={currentItem.drill}
              disabled={Boolean(session.lastResult)}
              result={session.lastResult}
              hotkeyCommand={hotkeyCommand}
              onSubmit={submitDrillAnswer}
            />
          </div>

          {/* Stable thumb-zone feedback & FSRS rating dock */}
          {session.lastResult && (
            <div
              role="status"
              aria-live="polite"
              className="animate-panel-in sticky bottom-0 -mx-4 mt-auto bg-background sm:-mx-6"
            >
              <div
                className={cn(
                  'border-t px-4 pb-4 pt-4 pb-safe sm:px-6',
                  session.lastResult.isCorrect
                    ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-success-foreground'
                    : 'border-[var(--destructive-border)] bg-[var(--destructive-soft)] text-destructive-foreground'
                )}
              >
              <div
                className={cn(
                  'flex items-center justify-between gap-2.5',
                  session.lastResult.isCorrect && 'animate-success-pop'
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Mascot mood={session.lastResult.isCorrect ? 'happy' : 'oops'} size="sm" />
                  <div className="flex min-w-0 items-center gap-1.5 text-[15px] font-bold leading-snug">
                    {session.lastResult.isCorrect ? (
                      <>
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--success)]" />
                        <span>Отлично</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-5 w-5 shrink-0 text-destructive" />
                        <span>Ошибка — вернём в хвост</span>
                      </>
                    )}
                  </div>
                </div>
                <SpeakButton
                  text={getSpeakableText(currentItem.drill)}
                  audioKey={`drill-${currentItem.drill.id}`}
                  label="Озвучить правильный ответ"
                  showHotkeyHint
                  compact
                />
              </div>

              {!session.lastResult.isCorrect && (
                <div className="mt-2 text-xs">
                  <div className="opacity-80">Правильный ответ:</div>
                  <div className="mt-0.5 text-[15px] font-bold text-foreground">
                    {session.lastResult.expectedDisplay}
                  </div>
                </div>
              )}

              {session.lastResult.diff && session.lastResult.diff.length > 0 && (
                <DiffPreview diff={session.lastResult.diff} />
              )}

              <p className="mt-2 text-xs leading-relaxed text-foreground/90">
                {session.lastResult.feedbackRu}
              </p>

              {session.lastResult.softWarningRu && (
                <div className="mt-2 flex items-start gap-1.5 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3 py-2 text-xs leading-snug text-warning-foreground">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
                  <span>{session.lastResult.softWarningRu}</span>
                </div>
              )}

              {/* FSRS preview & soft rating override (single write on Next) */}
              {session.pendingIntervalPreview && (
                <div className="mt-3.5">
                  <Separator className="mb-3 bg-foreground/10" />
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] font-medium text-muted-foreground">
                    <span>
                      Оценка:{' '}
                      <strong className="text-foreground">
                        {RATING_LABELS_RU[selectedRating]}
                      </strong>
                      {selectedRating === session.pendingDefaultRating ? ' (авто)' : ''}
                    </span>
                    {activeIntervalText && (
                      <span className="tabular-nums">Повтор через {activeIntervalText}</span>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {REVIEW_RATINGS.map((rating, idx) => {
                      const active = selectedRating === rating;
                      const intervalLabel = formatIntervalRu(
                        session.pendingIntervalPreview![rating],
                        previewNow
                      );
                      return (
                        <Button
                          key={rating}
                          type="button"
                          variant="outline"
                          onClick={() => {
                            hapticsService.trigger('tap');
                            selectPendingRating(rating);
                          }}
                          className={cn(
                            'pressable flex h-auto min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-center',
                            active
                              ? RATING_ACTIVE_CLASSES[rating]
                              : 'border-border bg-card text-foreground dark:bg-card dark:hover:bg-card/85'
                          )}
                        >
                          <span className="flex items-center gap-1 text-xs font-semibold leading-tight">
                            <span>{RATING_LABELS_RU[rating]}</span>
                            <kbd className="hidden rounded border border-current/25 bg-black/5 px-1 py-0.2 font-sans text-[9px] font-semibold leading-none opacity-75 sm:inline-flex dark:bg-white/10">
                              {idx + 1}
                            </kbd>
                          </span>
                          <span className="tabular-nums text-[11px] font-normal leading-tight opacity-85">
                            {intervalLabel}
                          </span>
                          <HapticOverlay />
                        </Button>
                      );
                    })}
                  </div>
                </div>
              )}

              <Button
                size="xl"
                disabled={session.isCommittingStep}
                onClick={() => {
                  hapticsService.trigger('tap');
                  void nextSessionStep();
                }}
                className={cn(
                  'pressable mt-3.5 min-h-13 w-full rounded-2xl text-[15px] font-semibold',
                  session.lastResult.isCorrect
                    ? 'border-[var(--success)] bg-[var(--success)] text-[var(--success-solid-fg)] hover:bg-[var(--success)]/90'
                    : 'border-destructive bg-destructive text-[var(--destructive-solid-fg)] hover:bg-destructive/90'
                )}
              >
                <span>Далее</span>
                <ArrowRight className="h-4 w-4" />
                <kbd className="hidden rounded border border-current/30 bg-black/10 px-1.5 py-0.5 font-sans text-[10px] font-semibold sm:inline-flex">
                  Enter
                </kbd>
                <HapticOverlay disabled={session.isCommittingStep} />
              </Button>
              </div>
            </div>
          )}

          {/* Quick in-session Grammar Rule Sheet */}
          {currentDrillGrammarNode && (
            <Sheet open={ruleSheetOpen} onOpenChange={setRuleSheetOpen}>
              <SheetPopup side="bottom" className="max-h-[85dvh] rounded-t-3xl">
                <SheetHeader className="pb-2 pr-14">
                  <SheetTitle className="text-base">Подсказка по правилу</SheetTitle>
                </SheetHeader>
                <SheetPanel className="px-4 pb-6 pt-2 sm:px-6">
                  <GrammarRuleCard node={currentDrillGrammarNode} defaultMode="compact" />
                </SheetPanel>
              </SheetPopup>
            </Sheet>
          )}
        </div>
      )}

      {/* Exit session confirmation Dialog */}
      <Dialog open={exitDialogOpen} onOpenChange={setExitDialogOpen}>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>Выйти из сессии?</DialogTitle>
            <DialogDescription>
              Пройденные шаги уже сохранены. Можно отложить сессию и продолжить с экрана «Сегодня»,
              либо завершить её полностью.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button
              size="lg"
              disabled={session.isCommittingStep}
              onClick={() => {
                setExitDialogOpen(false);
                void exitSession({ keepDraft: true });
              }}
              className="pressable h-auto min-h-12 w-full whitespace-normal rounded-xl py-2.5 text-center text-sm font-semibold"
            >
              Сохранить и выйти
            </Button>
            <Button
              variant="outline"
              size="lg"
              disabled={session.isCommittingStep}
              onClick={() => {
                setExitDialogOpen(false);
                void exitSession({ keepDraft: false });
              }}
              className="pressable h-auto min-h-12 w-full whitespace-normal rounded-xl border-[var(--destructive-border)] py-2.5 text-center text-sm font-semibold text-destructive-foreground hover:bg-[var(--destructive-soft)]"
            >
              Завершить без продолжения
            </Button>
            <Button
              variant="ghost"
              size="lg"
              onClick={() => setExitDialogOpen(false)}
              className="pressable min-h-11 w-full rounded-xl text-sm font-medium text-muted-foreground"
            >
              Остаться в сессии
            </Button>
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </div>
  );
}
