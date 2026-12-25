import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Lightbulb,
  X,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import type { DrillTemplate, DrillType } from '../../content/schemas';
import { audioService } from '../../core/audio/audioService';
import {
  formatIntervalRu,
  RATING_LABELS_RU,
  REVIEW_RATINGS,
  type ReviewRating,
} from '../../core/fsrs/scheduler';
import { SpeakButton } from '../audio/SpeakButton';
import { Mascot } from '../../components/Mascot';
import { GrammarRuleCard } from '../grammar/GrammarView';
import { useAppStore } from '../../store/useAppStore';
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
  again: 'border-[var(--danger)] bg-[var(--danger)] text-[var(--danger-fg)]',
  hard: 'border-[var(--warning)] bg-[var(--warning)] text-white',
  good: 'border-[var(--success)] bg-[var(--success)] text-[var(--success-fg)]',
  easy: 'border-[var(--info)] bg-[var(--info)] text-white',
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
      return drill.tokens
        .map((t, idx) => (idx === drill.errorIndex ? drill.correctCorrection : t))
        .join(' ');
  }
}

export function SessionView() {
  const session = useAppStore((s) => s.session);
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

  const [hotkeyCommand, setHotkeyCommand] = useState<HotkeyCommand | null>(null);

  const currentItem = session && !session.completed ? session.items[session.currentIndex] : undefined;
  const isMicroRule = currentItem?.stage === 'micro_rule';
  const isDialogue = currentItem?.stage === 'dialogue';
  const hasResult = Boolean(session?.lastResult);

  useEffect(() => {
    setHotkeyCommand(null);
  }, [currentItem?.uid]);

  const handleReplayAudio = useCallback(() => {
    if (!currentItem || currentItem.stage === 'micro_rule' || currentItem.stage === 'dialogue') {
      return;
    }
    if (!audioService.isSupported()) return;
    const text = session?.lastResult
      ? getSpeakableText(currentItem.drill)
      : currentItem.drill.type === 'morph_drill'
        ? currentItem.drill.sourceSentence
        : getSpeakableText(currentItem.drill);
    audioService.speak(text, {
      accent: audioAccent,
      rate: audioRate,
      audioKey: `drill-${currentItem.drill.id}`,
    });
  }, [currentItem, session?.lastResult, audioAccent, audioRate]);

  const handleSelectOptionNumber = useCallback((num: number) => {
    setHotkeyCommand({ seq: Date.now() + Math.random(), kind: 'select_option', optionNumber: num });
  }, []);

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
    enabled: Boolean(session && !session.completed && !isDialogue),
    hasResult,
    isMicroRule,
    onSelectOptionNumber: handleSelectOptionNumber,
    onCheckOrAdvance: handleCheckOrAdvance,
    onReplayAudio: handleReplayAudio,
    onRevealHint: handleRevealHint,
  });

  if (!session) return null;

  if (session.completed) {
    const totalAttempts = session.correctCount + session.mistakeCount;
    const accuracy =
      totalAttempts > 0 ? Math.round((session.correctCount / totalAttempts) * 100) : 100;

    return (
      <div className="animate-panel-in flex flex-1 flex-col items-center justify-center px-2 py-8 text-center">
        <Mascot
          mood="celebrate"
          size="lg"
          alt="Foxy празднует завершение сессии"
        />
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {session.mode === 'mistakes' ? 'Работа над ошибками завершена' : 'Сессия завершена'}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          FSRS обновил интервалы по темам и глаголам.
        </p>

        <div className="surface-card mt-6 grid w-full grid-cols-3 divide-x divide-[var(--border-subtle)] rounded-2xl">
          <div className="p-4">
            <div className="tabular-nums text-2xl font-bold text-[var(--success-text)]">
              {session.correctCount}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)]">верно</div>
          </div>
          <div className="p-4">
            <div className="tabular-nums text-2xl font-bold text-[var(--danger-text)]">
              {session.mistakeCount}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)]">ошибок</div>
          </div>
          <div className="p-4">
            <div className="tabular-nums text-2xl font-bold text-[var(--text-primary)]">
              {accuracy}%
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)]">точность</div>
          </div>
        </div>

        <div className="mt-7 flex w-full flex-col gap-2.5 pb-safe">
          <button
            type="button"
            onClick={() => void exitSession()}
            className="pressable btn-accent min-h-13 w-full rounded-2xl text-[15px] font-semibold"
          >
            На главный экран
          </button>
          <button
            type="button"
            onClick={() =>
              session.mode === 'mistakes' ? startMistakesSession() : startSession()
            }
            className="pressable flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card)] text-sm font-semibold text-[var(--text-primary)]"
          >
            <RotateCcw className="h-4 w-4" />
            Пройти ещё раз
          </button>
        </div>
      </div>
    );
  }

  if (!currentItem) return null;

  const progressRatio = Math.min(1, (session.currentIndex + 1) / Math.max(1, session.items.length));
  const selectedRating =
    session.selectedRating ?? session.pendingDefaultRating ?? 'good';
  const previewNow = session.pendingCheckedAt ? new Date(session.pendingCheckedAt) : new Date();
  const activeIntervalText = session.pendingIntervalPreview
    ? formatIntervalRu(session.pendingIntervalPreview[selectedRating], previewNow)
    : null;

  const progressColor =
    session.mode === 'mistakes'
      ? 'bg-[var(--danger)]'
      : currentItem.stage === 'dialogue'
        ? 'bg-[var(--info)]'
        : 'bg-[var(--accent)]';

  return (
    <div className="flex flex-1 flex-col">
      {/* Sticky compact top session bar */}
      <header className="flex items-center gap-3 pb-4">
        <button
          type="button"
          onClick={() => void exitSession()}
          aria-label="Выйти из сессии"
          className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <span className="truncate">
              {session.mode === 'mistakes' ? 'Работа над ошибками' : STAGE_LABELS[currentItem.stage]}
            </span>
            <span className="tabular-nums shrink-0 text-[var(--text-muted)]">
              {session.currentIndex + 1} / {session.items.length}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
            <div
              className={`progress-fill h-full w-full rounded-full ${progressColor}`}
              style={{ transform: `scaleX(${progressRatio})` }}
            />
          </div>
        </div>
      </header>

      {/* Micro-rule stage */}
      {currentItem.stage === 'micro_rule' ? (
        <div key={currentItem.uid} className="animate-item-in flex flex-1 flex-col gap-5">
          <div className="flex-1">
            <GrammarRuleCard node={currentItem.grammarNode} />
          </div>
          <div className="sticky bottom-0 -mx-4 mt-auto border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)]/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe">
            <button
              type="button"
              onClick={() => void nextSessionStep()}
              className="pressable btn-accent flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold"
            >
              <span>Понятно, к упражнениям</span>
              <ArrowRight className="h-4 w-4" />
              <kbd className="hidden rounded border border-current/30 bg-black/10 px-1.5 py-0.5 font-sans text-[10px] font-semibold sm:inline-flex">
                Enter
              </kbd>
            </button>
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
          {/* Prompt zone with generous breathing room */}
          <div className="flex-1 space-y-5 pb-6">
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    currentItem.stage === 'retry'
                      ? 'bg-[var(--danger-soft)] text-[var(--danger-text)]'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {DRILL_TYPE_LABELS[currentItem.drill.type]}
                </span>
                {currentItem.isRetry && (
                  <span className="rounded-full bg-[var(--warning-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--warning-text)]">
                    Повтор из хвоста
                  </span>
                )}
              </div>

              <h2 className="text-xl font-bold leading-snug tracking-tight text-[var(--text-primary)]">
                {currentItem.drill.promptRu}
              </h2>

              {currentItem.drill.hintRu && !session.lastResult && (
                <div>
                  {session.hintVisible ? (
                    <div className="animate-panel-in flex items-start gap-2 rounded-2xl bg-[var(--warning-soft)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--warning-text)]">
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
                      <span>{currentItem.drill.hintRu}</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={revealHint}
                      className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-xl px-1 text-xs font-semibold text-[var(--warning-text)] hover:underline"
                    >
                      <Lightbulb className="h-4 w-4 text-[var(--warning)]" />
                      <span>Показать подсказку</span>
                      <kbd className="hidden rounded border border-[var(--warning-border)] bg-[var(--warning-soft)] px-1.5 py-0.5 font-sans text-[10px] font-semibold sm:inline-flex">
                        H
                      </kbd>
                    </button>
                  )}
                </div>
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
              className={`sticky bottom-0 -mx-4 mt-auto border-t px-4 pb-4 pt-4 pb-safe ${
                session.lastResult.isCorrect
                  ? 'animate-panel-in border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success-text)]'
                  : 'animate-panel-in border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger-text)]'
              }`}
            >
              <div
                className={`flex items-center justify-between gap-2.5 ${
                  session.lastResult.isCorrect ? 'animate-success-pop' : ''
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Mascot
                    mood={session.lastResult.isCorrect ? 'happy' : 'oops'}
                    size="sm"
                  />
                  <div className="flex min-w-0 items-center gap-1.5 text-[15px] font-bold leading-snug">
                    {session.lastResult.isCorrect ? (
                      <>
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--success)]" />
                        <span>Отлично</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-5 w-5 shrink-0 text-[var(--danger)]" />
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
                  <div className="mt-0.5 text-[15px] font-bold text-[var(--text-primary)]">
                    {session.lastResult.expectedDisplay}
                  </div>
                </div>
              )}

              {session.lastResult.diff && session.lastResult.diff.length > 0 && (
                <DiffPreview diff={session.lastResult.diff} />
              )}

              <p className="mt-2 text-xs leading-relaxed text-[var(--text-primary)]/90">
                {session.lastResult.feedbackRu}
              </p>

              {/* FSRS preview & soft rating override (single write on Next) */}
              {session.pendingIntervalPreview && (
                <div className="mt-3.5 border-t border-black/10 pt-3 dark:border-white/10">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                    <span>
                      Оценка:{' '}
                      <strong className="text-[var(--text-primary)]">
                        {RATING_LABELS_RU[selectedRating]}
                      </strong>
                      {selectedRating === session.pendingDefaultRating ? ' (авто)' : ''}
                    </span>
                    {activeIntervalText && (
                      <span className="tabular-nums">Повтор через {activeIntervalText}</span>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {REVIEW_RATINGS.map((rating) => {
                      const active = selectedRating === rating;
                      const intervalLabel = formatIntervalRu(
                        session.pendingIntervalPreview![rating],
                        previewNow
                      );
                      return (
                        <button
                          key={rating}
                          type="button"
                          onClick={() => selectPendingRating(rating)}
                          className={`pressable flex min-h-12 flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-center ${
                            active
                              ? RATING_ACTIVE_CLASSES[rating]
                              : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)]'
                          }`}
                        >
                          <span className="text-xs font-semibold leading-tight">
                            {RATING_LABELS_RU[rating]}
                          </span>
                          <span className="tabular-nums mt-0.5 text-[11px] leading-tight opacity-85">
                            {intervalLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={session.isCommittingStep}
                onClick={() => void nextSessionStep()}
                className={`pressable mt-3.5 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold disabled:opacity-60 ${
                  session.lastResult.isCorrect
                    ? 'bg-[var(--success)] text-[var(--success-fg)] hover:bg-[var(--success-hover)]'
                    : 'bg-[var(--danger)] text-[var(--danger-fg)] hover:bg-[var(--danger-hover)]'
                }`}
              >
                <span>Далее</span>
                <ArrowRight className="h-4 w-4" />
                <kbd className="hidden rounded border border-current/30 bg-black/10 px-1.5 py-0.5 font-sans text-[10px] font-semibold sm:inline-flex">
                  Enter
                </kbd>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
