import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, FastForward, Lightbulb, MessageCircle, XCircle } from 'lucide-react';
import type { Dialogue, DialogueTurn } from '../../content/schemas';
import { checkDialogueGap, type CheckResult } from '../../core/evaluator/checker';
import { SpeakButton } from '../audio/SpeakButton';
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
    setResultsByTurn((prev) => ({ ...prev, [turn.id]: res }));
  };

  const submitInput = (turn: DialogueTurn, event: FormEvent) => {
    event.preventDefault();
    if (!turn.gap || turn.gap.mode !== 'input' || resultsByTurn[turn.id]) return;
    const text = (inputDrafts[turn.id] ?? '').trim();
    if (!text) return;
    const res = checkDialogueGap(turn.gap, { mode: 'input', text });
    setResultsByTurn((prev) => ({ ...prev, [turn.id]: res }));
  };

  const handleContinue = () => {
    if (allDone) {
      onComplete();
      return;
    }
    if (!currentNeedsAnswer && revealedCount < dialogue.turns.length) {
      setRevealedCount((prev) => prev + 1);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 space-y-4 pb-6">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--info-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--info-text)]">
              <MessageCircle className="h-3.5 w-3.5" />
              Мини-диалог
            </div>
            <h2 className="mt-2 text-xl font-bold leading-snug tracking-tight text-[var(--text-primary)]">
              {dialogue.title}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{dialogue.contextRu}</p>
          </div>

          <button
            type="button"
            disabled={isCommitting}
            onClick={onSkip}
            className="pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-[var(--text-secondary)]"
          >
            <FastForward className="h-3.5 w-3.5" />
            Пропустить
          </button>
        </div>

        {/* Flattened chat stream (no nested border frame) */}
        <div className="space-y-3.5 pt-1">
          {visibleTurns.map((turn) => {
            const isA = turn.speaker === 'A';
            const result = resultsByTurn[turn.id];
            const [before = '', after = ''] = turn.textEn.split('___');
            const resolvedText = getResolvedTurnText(turn);

            return (
              <div
                key={turn.id}
                className={`animate-chat-in flex flex-col ${isA ? 'items-start' : 'items-end'}`}
              >
                <div className="mb-0.5 flex items-center gap-1 px-1 text-xs font-medium text-[var(--text-muted)]">
                  <span>{turn.speakerName}</span>
                  <SpeakButton
                    text={resolvedText}
                    audioKey={turn.audioKey ?? `dlg-${dialogue.id}-${turn.id}`}
                    label={`Озвучить реплику ${turn.speakerName}`}
                    compact
                  />
                </div>

                <div
                  className={`w-full max-w-[92%] rounded-2xl px-4 py-3 text-[15px] ${
                    result && !result.isCorrect ? 'animate-shake' : ''
                  } ${
                    isA
                      ? 'rounded-tl-sm border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)]'
                      : 'rounded-tr-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  }`}
                >
                  {turn.gap ? (
                    <p className="font-medium leading-relaxed">
                      {before}
                      <span
                        className={`mx-1 inline-block rounded-md px-2 py-0.5 font-bold ${
                          result
                            ? result.isCorrect
                              ? 'bg-[var(--success-soft)] text-[var(--success-text)]'
                              : 'bg-[var(--danger-soft)] text-[var(--danger-text)]'
                            : 'bg-[var(--surface-card)] text-[var(--accent-soft-text)] underline decoration-[var(--accent)] decoration-2 underline-offset-4'
                        }`}
                      >
                        {result ? result.expectedDisplay : '___'}
                      </span>
                      {after}
                    </p>
                  ) : (
                    <p className="font-medium leading-relaxed">{turn.textEn}</p>
                  )}

                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{turn.textRu}</p>

                  {/* Interactive gap controls */}
                  {turn.gap && !result && (
                    <div className="mt-3 space-y-2.5 border-t border-black/10 pt-3 dark:border-white/10">
                      {turn.gap.hintRu && (
                        hintShown[turn.id] ? (
                          <div className="animate-panel-in flex items-start gap-1.5 rounded-xl bg-[var(--warning-soft)] px-3 py-2 text-xs text-[var(--warning-text)]">
                            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
                            <span>{turn.gap.hintRu}</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setHintShown((prev) => ({ ...prev, [turn.id]: true }))}
                            className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-xl px-1 text-xs font-semibold text-[var(--warning-text)] hover:underline"
                          >
                            <Lightbulb className="h-3.5 w-3.5 text-[var(--warning)]" />
                            Подсказка
                          </button>
                        )
                      )}

                      {turn.gap.mode === 'choice' ? (
                        <div className="flex flex-wrap gap-2">
                          {turn.gap.options.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => submitChoice(turn, opt.id)}
                              className="pressable min-h-11 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
                            >
                              {opt.text}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <form onSubmit={(e) => submitInput(turn, e)} className="flex gap-2">
                          <input
                            type="text"
                            value={inputDrafts[turn.id] ?? ''}
                            onChange={(e) =>
                              setInputDrafts((prev) => ({ ...prev, [turn.id]: e.target.value }))
                            }
                            placeholder="Впиши форму…"
                            autoCorrect="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                          />
                          <button
                            type="submit"
                            disabled={!(inputDrafts[turn.id] ?? '').trim()}
                            className="pressable btn-accent min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold disabled:opacity-40"
                          >
                            ОК
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  {result && (
                    <div
                      className={`animate-panel-in mt-3 rounded-xl px-3 py-2.5 text-xs ${
                        result.isCorrect
                          ? 'bg-[var(--success-soft)] text-[var(--success-text)]'
                          : 'bg-[var(--danger-soft)] text-[var(--danger-text)]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        {result.isCorrect ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--success)]" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-[var(--danger)]" />
                        )}
                        <span>
                          {result.isCorrect
                            ? 'Верно'
                            : `Правильно: ${result.expectedDisplay}`}
                        </span>
                      </div>
                      {result.diff && result.diff.length > 0 && <DiffPreview diff={result.diff} />}
                      <p className="mt-1 leading-relaxed text-[var(--text-primary)]/90">
                        {result.feedbackRu}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sticky thumb-zone action */}
      <div className="sticky bottom-0 -mx-4 mt-auto border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)]/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe">
        <button
          type="button"
          disabled={currentNeedsAnswer || isCommitting}
          onClick={handleContinue}
          className="pressable btn-accent flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>{allDone ? 'Завершить сессию' : 'Следующая реплика'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
