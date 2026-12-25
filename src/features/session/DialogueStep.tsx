import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, FastForward, Info, Lightbulb, MessageCircle, XCircle } from 'lucide-react';
import { HapticOverlay } from '@/components/HapticOverlay';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { Dialogue, DialogueTurn } from '@/content/schemas';
import { checkDialogueGap, type CheckResult } from '@/core/evaluator/checker';
import { hapticsService } from '@/core/feedback/hapticsService';
import { SpeakButton } from '@/features/audio/SpeakButton';
import { DiffPreview } from './DrillRenderers';

interface DialogueStepProps {
  dialogue: Dialogue;
  isCommitting: boolean;
  onComplete: () => void;
  onSkip: () => void;
}

function getResolvedTurnText(turn: DialogueTurn): string {
  if (!turn.gap) return turn.textEn;
  const answer =
    turn.gap.mode === 'choice'
      ? turn.gap.options.find((o) => o.isCorrect)?.text ?? ''
      : turn.gap.canonicalAnswer;
  return turn.textEn.replace('___', answer).replace(/\s+/g, ' ').trim();
}

export function DialogueStep({ dialogue, isCommitting, onComplete, onSkip }: DialogueStepProps) {
  const [revealedCount, setRevealedCount] = useState(1);
  const [resultsByTurn, setResultsByTurn] = useState<Record<string, CheckResult>>({});
  const [inputDrafts, setInputDrafts] = useState<Record<string, string>>({});
  const [hintShown, setHintShown] = useState<Record<string, boolean>>({});

  const visibleTurns = dialogue.turns.slice(0, revealedCount);
  const currentTurn = dialogue.turns[revealedCount - 1];
  const currentNeedsAnswer = Boolean(currentTurn?.gap && !resultsByTurn[currentTurn.id]);
  const allRevealed = revealedCount >= dialogue.turns.length;
  const allDone = allRevealed && !currentNeedsAnswer;

  const submitChoice = (turn: DialogueTurn, optionId: string) => {
    if (!turn.gap || turn.gap.mode !== 'choice' || resultsByTurn[turn.id]) return;
    const res = checkDialogueGap(turn.gap, { mode: 'choice', optionId });
    hapticsService.trigger(res.isCorrect ? 'success' : 'error');
    setResultsByTurn((prev) => ({ ...prev, [turn.id]: res }));
  };

  const submitInputTurn = (turn: DialogueTurn) => {
    if (!turn.gap || turn.gap.mode !== 'input' || resultsByTurn[turn.id]) return;
    const text = (inputDrafts[turn.id] ?? '').trim();
    if (!text) return;
    const res = checkDialogueGap(turn.gap, { mode: 'input', text });
    hapticsService.trigger(res.isCorrect ? 'success' : 'error');
    setResultsByTurn((prev) => ({ ...prev, [turn.id]: res }));
  };

  const submitInput = (turn: DialogueTurn, event: FormEvent) => {
    event.preventDefault();
    submitInputTurn(turn);
  };

  const handleContinue = () => {
    if (allDone) {
      onComplete();
      return;
    }
    if (!currentNeedsAnswer && revealedCount < dialogue.turns.length) {
      hapticsService.trigger('tap');
      setRevealedCount((prev) => prev + 1);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 space-y-4 pb-6">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Badge variant="info" className="gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
              <MessageCircle className="h-3.5 w-3.5" />
              Мини-диалог
            </Badge>
            <h2 className="mt-2 text-xl font-bold leading-snug tracking-tight text-foreground">
              {dialogue.title}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{dialogue.contextRu}</p>
          </div>

          <Button
            variant="outline"
            size="sm"
            disabled={isCommitting}
            onClick={onSkip}
            className="pressable min-h-11 shrink-0 rounded-xl px-3 text-xs font-semibold"
          >
            <FastForward className="h-3.5 w-3.5" />
            Пропустить
          </Button>
        </div>

        {/* Chat stream */}
        <div className="space-y-3.5 pt-1">
          {visibleTurns.map((turn) => {
            const isA = turn.speaker === 'A';
            const result = resultsByTurn[turn.id];
            const [before = '', after = ''] = turn.textEn.split('___');
            const resolvedText = getResolvedTurnText(turn);
            // Не спойлерим правильный ответ озвучкой, пока пользователь не заполнил пропуск!
            const canSpeakTurn = !turn.gap || Boolean(result);

            return (
              <div
                key={turn.id}
                className={cn('animate-chat-in flex flex-col', isA ? 'items-start' : 'items-end')}
              >
                <div className="mb-0.5 flex items-center gap-1 px-1 text-xs font-medium text-muted-foreground">
                  <span>{turn.speakerName}</span>
                  {canSpeakTurn && (
                    <SpeakButton
                      text={resolvedText}
                      audioKey={turn.audioKey ?? `dlg-${dialogue.id}-${turn.id}`}
                      label={`Озвучить реплику ${turn.speakerName}`}
                      compact
                    />
                  )}
                </div>

                <div
                  className={cn(
                    'w-full max-w-[92%] rounded-2xl border px-4 py-3 text-[15px]',
                    result && !result.isCorrect && 'animate-shake',
                    isA
                      ? 'rounded-tl-sm border-border bg-card text-foreground'
                      : 'rounded-tr-sm border-[var(--primary-border)] bg-[var(--primary-soft)] text-foreground'
                  )}
                >
                  {turn.gap ? (
                    <p className="font-medium leading-relaxed">
                      {before}
                      <span
                        className={cn(
                          'mx-1 inline-block rounded-md px-2 py-0.5 font-bold',
                          result
                            ? result.isCorrect
                              ? 'bg-[var(--success-soft)] text-success-foreground'
                              : 'bg-[var(--destructive-soft)] text-destructive-foreground'
                            : 'bg-card text-[var(--primary-soft-foreground)] underline decoration-primary decoration-2 underline-offset-4'
                        )}
                      >
                        {result ? result.expectedDisplay : '___'}
                      </span>
                      {after}
                    </p>
                  ) : (
                    <p className="font-medium leading-relaxed">{turn.textEn}</p>
                  )}

                  <p className="mt-1 text-xs text-muted-foreground">{turn.textRu}</p>

                  {/* Interactive gap controls */}
                  {turn.gap && !result && (
                    <div className="mt-3 space-y-2.5 border-t border-foreground/10 pt-3">
                      {turn.gap.hintRu && (
                        <Collapsible
                          open={Boolean(hintShown[turn.id])}
                          onOpenChange={(open) =>
                            setHintShown((prev) => ({ ...prev, [turn.id]: open }))
                          }
                        >
                          {!hintShown[turn.id] && (
                            <CollapsibleTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="pressable -ml-2 min-h-11 rounded-xl px-2 text-xs font-semibold text-warning-foreground"
                                />
                              }
                            >
                              <Lightbulb className="h-3.5 w-3.5 text-[var(--warning)]" />
                              Подсказка
                            </CollapsibleTrigger>
                          )}
                          <CollapsiblePanel>
                            <div className="flex items-start gap-1.5 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3 py-2 text-xs text-warning-foreground">
                              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
                              <span>{turn.gap.hintRu}</span>
                            </div>
                          </CollapsiblePanel>
                        </Collapsible>
                      )}

                      {turn.gap.mode === 'choice' ? (
                        <div className="flex flex-wrap gap-2">
                          {turn.gap.options.map((opt) => (
                            <Button
                              key={opt.id}
                              type="button"
                              variant="outline"
                              onClick={() => submitChoice(turn, opt.id)}
                              className="pressable min-h-11 rounded-xl px-3.5 text-sm font-semibold"
                            >
                              {opt.text}
                              <HapticOverlay />
                            </Button>
                          ))}
                        </div>
                      ) : (
                        <form onSubmit={(e) => submitInput(turn, e)} className="flex gap-2">
                          <Input
                            type="text"
                            value={inputDrafts[turn.id] ?? ''}
                            onChange={(e) =>
                              setInputDrafts((prev) => ({ ...prev, [turn.id]: e.target.value }))
                            }
                            placeholder="Впиши форму…"
                            autoCorrect="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            className="min-w-0 flex-1 rounded-xl bg-card [&_input]:min-h-11 [&_input]:text-sm"
                          />
                          <Button
                            type="button"
                            disabled={!(inputDrafts[turn.id] ?? '').trim()}
                            onClick={() => submitInputTurn(turn)}
                            className="pressable min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold"
                          >
                            ОК
                            <HapticOverlay disabled={!(inputDrafts[turn.id] ?? '').trim()} />
                          </Button>
                        </form>
                      )}
                    </div>
                  )}

                  {result && (
                    <div
                      className={cn(
                        'animate-panel-in mt-3 rounded-xl px-3 py-2.5 text-xs',
                        result.isCorrect
                          ? 'bg-[var(--success-soft)] text-success-foreground'
                          : 'bg-[var(--destructive-soft)] text-destructive-foreground'
                      )}
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        {result.isCorrect ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--success)]" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-destructive" />
                        )}
                        <span>
                          {result.isCorrect ? 'Верно' : `Правильно: ${result.expectedDisplay}`}
                        </span>
                      </div>
                      {result.diff && result.diff.length > 0 && <DiffPreview diff={result.diff} />}
                      <p className="mt-1 leading-relaxed text-foreground/90">{result.feedbackRu}</p>
                      {result.softWarningRu && (
                        <div className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)] px-2.5 py-1.5 text-[11px] leading-snug text-warning-foreground">
                          <Info className="mt-0.5 h-3 w-3 shrink-0 text-[var(--warning)]" />
                          <span>{result.softWarningRu}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sticky thumb-zone action */}
      <div className="sticky bottom-0 -mx-4 mt-auto border-t border-border bg-background/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe sm:-mx-6 sm:px-6">
        <Button
          size="xl"
          disabled={currentNeedsAnswer || isCommitting}
          onClick={handleContinue}
          className="pressable min-h-13 w-full rounded-2xl text-[15px] font-semibold"
        >
          <span>{allDone ? 'Завершить сессию' : 'Следующая реплика'}</span>
          <ArrowRight className="h-4 w-4" />
          <HapticOverlay disabled={currentNeedsAnswer || isCommitting} />
        </Button>
      </div>
    </div>
  );
}
