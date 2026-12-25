import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { HapticOverlay } from '@/components/HapticOverlay';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type {
  ContrastClozeDrill,
  DrillTemplate,
  ErrorSpottingDrill,
  MicroTranslateDrill,
  MorphDrill,
  TileBuilderDrill,
} from '@/content/schemas';
import type { CheckResult, DiffToken, DrillAnswer } from '@/core/evaluator/checker';
import { hapticsService } from '@/core/feedback/hapticsService';

export interface HotkeyCommand {
  seq: number;
  kind: 'select_option' | 'submit';
  optionNumber?: number;
}

interface DrillRendererProps {
  drill: DrillTemplate;
  disabled: boolean;
  result: CheckResult | null;
  hotkeyCommand?: HotkeyCommand | null;
  onSubmit: (answer: DrillAnswer) => void;
}

function KeyHint({ label }: { label: string }) {
  return (
    <kbd className="hidden rounded border border-current/25 bg-black/5 px-1.5 py-0.5 font-sans text-[10px] font-semibold leading-none opacity-80 sm:inline-flex dark:bg-white/10">
      {label}
    </kbd>
  );
}

function deterministicShuffle(items: string[], seedText: string): string[] {
  const copy = [...items];
  let seed = 0;
  for (let i = 0; i < seedText.length; i++) {
    seed = (seed * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = copy[i];
    const swap = copy[j];
    if (tmp !== undefined && swap !== undefined) {
      copy[i] = swap;
      copy[j] = tmp;
    }
  }
  return copy;
}

export function DiffPreview({ diff }: { diff: DiffToken[] }) {
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Сравнение с правильным ответом">
      {diff.map((token, idx) => {
        if (token.status === 'equal') {
          return (
            <span
              key={`${token.text}-${idx}`}
              className="rounded-lg bg-card px-2 py-1 text-xs font-medium text-foreground"
            >
              {token.text}
            </span>
          );
        }
        if (token.status === 'missing') {
          return (
            <span
              key={`${token.text}-${idx}`}
              className="rounded-lg border border-dashed border-[var(--success)] bg-[var(--success-soft)] px-2 py-1 text-xs font-semibold text-success-foreground"
              title="Пропущенное слово"
            >
              + {token.text}
            </span>
          );
        }
        return (
          <span
            key={`${token.text}-${idx}`}
            className="rounded-lg bg-card px-2 py-1 text-xs font-semibold text-destructive-foreground line-through decoration-2"
            title="Лишнее слово"
          >
            {token.text}
          </span>
        );
      })}
    </div>
  );
}

function ContrastClozeRenderer({
  drill,
  disabled,
  result,
  hotkeyCommand,
  onSubmit,
}: {
  drill: ContrastClozeDrill;
  disabled: boolean;
  result: CheckResult | null;
  hotkeyCommand?: HotkeyCommand | null;
  onSubmit: (answer: DrillAnswer) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const lastHandledSeqRef = useRef<number>(0);
  const selectedOpt = drill.options.find((o) => o.id === selectedId);
  const isWrong = Boolean(result && !result.isCorrect);

  useEffect(() => {
    if (!hotkeyCommand || hotkeyCommand.seq === lastHandledSeqRef.current) return;
    lastHandledSeqRef.current = hotkeyCommand.seq;
    if (disabled) return;
    if (hotkeyCommand.kind === 'select_option' && hotkeyCommand.optionNumber) {
      const target = drill.options[hotkeyCommand.optionNumber - 1];
      if (target) {
        setSelectedId(target.id);
      }
    } else if (hotkeyCommand.kind === 'submit' && selectedId) {
      onSubmit({ type: 'contrast_cloze', optionId: selectedId });
    }
  }, [hotkeyCommand, disabled, drill.options, selectedId, onSubmit]);

  return (
    <div className="space-y-5">
      <Card
        className={cn(
          'rounded-2xl p-5 text-[19px] font-semibold leading-relaxed text-foreground',
          isWrong && 'animate-shake border-[var(--destructive-border)]'
        )}
      >
        <div>
          {drill.sentenceBefore}{' '}
          <span
            className={cn(
              'inline-block min-w-24 rounded-lg px-2.5 py-0.5 text-center underline decoration-2 underline-offset-4 transition-colors duration-150',
              result
                ? result.isCorrect
                  ? 'bg-[var(--success-soft)] text-success-foreground decoration-[var(--success)]'
                  : 'bg-[var(--destructive-soft)] text-destructive-foreground decoration-destructive'
                : 'bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)] decoration-primary'
            )}
          >
            {selectedOpt ? selectedOpt.text : '___'}
          </span>{' '}
          {drill.sentenceAfter}
        </div>
      </Card>

      <div className="space-y-2.5">
        {drill.options.map((option, idx) => {
          const isSelected = selectedId === option.id;
          let classes = 'border-border bg-card text-foreground hover:border-[var(--primary-border)]';
          if (result) {
            if (option.isCorrect) {
              classes =
                'border-[var(--success)] bg-[var(--success-soft)] text-success-foreground';
            } else if (isSelected) {
              classes =
                'border-destructive bg-[var(--destructive-soft)] text-destructive-foreground';
            } else {
              classes = 'border-border bg-muted/60 text-muted-foreground';
            }
          } else if (isSelected) {
            classes =
              'border-primary bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]';
          }

          return (
            <button
              key={option.id}
              type="button"
              disabled={disabled}
              onClick={() => {
                hapticsService.trigger('tap');
                setSelectedId(option.id);
              }}
              className={cn(
                'pressable relative flex min-h-13 w-full flex-col justify-center rounded-2xl border px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
                classes
              )}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[15px] font-semibold">{option.text}</span>
                {!result && idx < 4 && <KeyHint label={String(idx + 1)} />}
              </div>
              {result && (isSelected || option.isCorrect) && (
                <span className="mt-1.5 text-xs font-normal leading-relaxed text-foreground/90">
                  {option.isCorrect && !isSelected
                    ? `Правильный вариант: ${option.explanationRu.replace(/^Верно!\s*/i, '')}`
                    : option.explanationRu}
                </span>
              )}
              <HapticOverlay disabled={disabled} />
            </button>
          );
        })}
      </div>

      {!result && (
        <div className="sticky bottom-0 -mx-4 border-t border-border bg-background/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe sm:-mx-6 sm:px-6">
          <Button
            size="xl"
            disabled={!selectedId || disabled}
            onClick={() => selectedId && onSubmit({ type: 'contrast_cloze', optionId: selectedId })}
            className="pressable min-h-13 w-full rounded-2xl text-[15px] font-semibold"
          >
            <span>Проверить</span>
            <KeyHint label="Enter" />
            <HapticOverlay disabled={!selectedId || disabled} />
          </Button>
        </div>
      )}
    </div>
  );
}

function MorphDrillRenderer({
  drill,
  disabled,
  result,
  hotkeyCommand,
  onSubmit,
}: {
  drill: MorphDrill;
  disabled: boolean;
  result: CheckResult | null;
  hotkeyCommand?: HotkeyCommand | null;
  onSubmit: (answer: DrillAnswer) => void;
}) {
  const [text, setText] = useState('');
  const lastHandledSeqRef = useRef<number>(0);
  const isWrong = Boolean(result && !result.isCorrect);

  useEffect(() => {
    if (!hotkeyCommand || hotkeyCommand.seq === lastHandledSeqRef.current) return;
    lastHandledSeqRef.current = hotkeyCommand.seq;
    if (disabled) return;
    if (hotkeyCommand.kind === 'submit' && text.trim()) {
      onSubmit({ type: 'morph_drill', text });
    }
  }, [hotkeyCommand, disabled, text, onSubmit]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || disabled) return;
    onSubmit({ type: 'morph_drill', text });
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat && text.trim() && !disabled) {
        onSubmit({ type: 'morph_drill', text });
      }
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Card className="rounded-2xl p-5">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {drill.instructionRu}
        </div>
        <div className="mt-2 text-[19px] font-semibold leading-snug text-foreground">
          {drill.sourceSentence}
        </div>
      </Card>

      <Textarea
        rows={2}
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleTextareaKeyDown}
        placeholder="Напиши преобразованное предложение…"
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        className={cn(
          'rounded-2xl bg-card [&_textarea]:min-h-16 [&_textarea]:px-3.5 [&_textarea]:py-3 [&_textarea]:text-base [&_textarea]:leading-snug',
          isWrong && 'animate-shake border-destructive',
          result?.isCorrect && 'border-[var(--success)]'
        )}
      />

      {!result && (
        <div className="sticky bottom-0 -mx-4 border-t border-border bg-background/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe sm:-mx-6 sm:px-6">
          <Button
            type="button"
            size="xl"
            disabled={!text.trim() || disabled}
            onClick={() => text.trim() && !disabled && onSubmit({ type: 'morph_drill', text })}
            className="pressable min-h-13 w-full rounded-2xl text-[15px] font-semibold"
          >
            <span>Проверить</span>
            <KeyHint label="Enter" />
            <HapticOverlay disabled={!text.trim() || disabled} />
          </Button>
        </div>
      )}
    </form>
  );
}

function TileBuilderRenderer({
  drill,
  disabled,
  result,
  hotkeyCommand,
  onSubmit,
}: {
  drill: TileBuilderDrill;
  disabled: boolean;
  result: CheckResult | null;
  hotkeyCommand?: HotkeyCommand | null;
  onSubmit: (answer: DrillAnswer) => void;
}) {
  const pool = useMemo(
    () =>
      deterministicShuffle(
        [...drill.correctSequence, ...drill.distractors].map((text, idx) => `${idx}:${text}`),
        drill.id
      ).map((entry) => {
        const sep = entry.indexOf(':');
        return {
          key: entry,
          text: entry.slice(sep + 1),
        };
      }),
    [drill.correctSequence, drill.distractors, drill.id]
  );

  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const lastHandledSeqRef = useRef<number>(0);
  const isWrong = Boolean(result && !result.isCorrect);

  const selectedTiles = selectedKeys
    .map((key) => pool.find((p) => p.key === key))
    .filter((p): p is { key: string; text: string } => Boolean(p));

  useEffect(() => {
    if (!hotkeyCommand || hotkeyCommand.seq === lastHandledSeqRef.current) return;
    lastHandledSeqRef.current = hotkeyCommand.seq;
    if (disabled) return;
    if (hotkeyCommand.kind === 'submit' && selectedTiles.length > 0) {
      onSubmit({
        type: 'tile_builder',
        tokens: selectedTiles.map((t) => t.text),
      });
    }
  }, [hotkeyCommand, disabled, selectedTiles, onSubmit]);

  const toggleSelect = (key: string) => {
    if (disabled) return;
    hapticsService.trigger('tap');
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  return (
    <div className="space-y-5">
      <div
        className={cn(
          'min-h-24 rounded-2xl border-2 border-dashed p-3.5 transition-colors duration-150',
          isWrong
            ? 'animate-shake border-destructive bg-[var(--destructive-soft)]/50'
            : result?.isCorrect
              ? 'border-[var(--success)] bg-[var(--success-soft)]/50'
              : 'border-[var(--border-strong)] bg-muted/70'
        )}
      >
        {selectedTiles.length === 0 ? (
          <p className="py-5 text-center text-xs font-medium text-muted-foreground">
            Нажимай на слова ниже, чтобы собрать фразу
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {selectedTiles.map((tile) => (
              <Button
                key={tile.key}
                type="button"
                disabled={disabled}
                onClick={() => toggleSelect(tile.key)}
                className="pressable animate-tile-in min-h-11 min-w-11 rounded-xl px-3.5 text-[15px] font-semibold"
              >
                {tile.text}
                <HapticOverlay disabled={disabled} />
              </Button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {pool.map((tile) => {
          const used = selectedKeys.includes(tile.key);
          return (
            <Button
              key={tile.key}
              type="button"
              variant="outline"
              disabled={disabled || used}
              onClick={() => toggleSelect(tile.key)}
              className={cn(
                'pressable min-h-11 min-w-11 rounded-xl px-3.5 text-[15px] font-semibold',
                used && 'border-dashed bg-muted/50 text-transparent opacity-45'
              )}
            >
              {tile.text}
              <HapticOverlay disabled={disabled || used} />
            </Button>
          );
        })}
      </div>

      {!result && (
        <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-border bg-background/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe sm:-mx-6 sm:px-6">
          <Button
            type="button"
            variant="outline"
            size="xl"
            disabled={selectedKeys.length === 0 || disabled}
            onClick={() => {
              hapticsService.trigger('tap');
              setSelectedKeys([]);
            }}
            className="pressable min-h-13 rounded-2xl px-4 text-sm font-semibold"
          >
            Сброс
            <HapticOverlay disabled={selectedKeys.length === 0 || disabled} />
          </Button>
          <Button
            type="button"
            size="xl"
            disabled={selectedTiles.length === 0 || disabled}
            onClick={() =>
              onSubmit({
                type: 'tile_builder',
                tokens: selectedTiles.map((t) => t.text),
              })
            }
            className="pressable min-h-13 flex-1 rounded-2xl text-[15px] font-semibold"
          >
            <span>Проверить</span>
            <KeyHint label="Enter" />
            <HapticOverlay disabled={selectedTiles.length === 0 || disabled} />
          </Button>
        </div>
      )}
    </div>
  );
}

function ErrorSpottingRenderer({
  drill,
  disabled,
  result,
  hotkeyCommand,
  onSubmit,
}: {
  drill: ErrorSpottingDrill;
  disabled: boolean;
  result: CheckResult | null;
  hotkeyCommand?: HotkeyCommand | null;
  onSubmit: (answer: DrillAnswer) => void;
}) {
  const [selectedRange, setSelectedRange] = useState<{ start: number; end: number } | null>(null);
  const [selectedCorrection, setSelectedCorrection] = useState<string | null>(null);
  const lastHandledSeqRef = useRef<number>(0);
  const isWrong = Boolean(result && !result.isCorrect);

  const expectedStart = drill.errorIndex;
  const expectedEnd = drill.errorEndIndex ?? drill.errorIndex;
  const selectedSpanText = selectedRange
    ? drill.tokens.slice(selectedRange.start, selectedRange.end + 1).join(' ')
    : '';

  const handleTokenClick = (idx: number) => {
    if (disabled) return;
    hapticsService.trigger('tap');
    setSelectedRange((prev) => {
      if (!prev) {
        return { start: idx, end: idx };
      }
      if (prev.start === idx && prev.end === idx) {
        return null;
      }
      if (idx === prev.start - 1) {
        return { start: idx, end: prev.end };
      }
      if (idx === prev.end + 1) {
        return { start: prev.start, end: idx };
      }
      if (idx === prev.start && prev.end > prev.start) {
        return { start: prev.start + 1, end: prev.end };
      }
      if (idx === prev.end && prev.end > prev.start) {
        return { start: prev.start, end: prev.end - 1 };
      }
      return { start: idx, end: idx };
    });
  };

  useEffect(() => {
    if (!hotkeyCommand || hotkeyCommand.seq === lastHandledSeqRef.current) return;
    lastHandledSeqRef.current = hotkeyCommand.seq;
    if (disabled) return;
    if (
      hotkeyCommand.kind === 'select_option' &&
      hotkeyCommand.optionNumber &&
      selectedRange !== null
    ) {
      const option = drill.correctionOptions[hotkeyCommand.optionNumber - 1];
      if (option) {
        setSelectedCorrection(option);
      }
    } else if (hotkeyCommand.kind === 'submit' && selectedRange !== null && selectedCorrection) {
      onSubmit({
        type: 'error_spotting',
        tokenIndex: selectedRange.start,
        tokenEndIndex: selectedRange.end,
        correction: selectedCorrection,
      });
    }
  }, [hotkeyCommand, disabled, selectedRange, selectedCorrection, drill.correctionOptions, onSubmit]);

  return (
    <div className="space-y-5">
      <Card
        className={cn(
          'rounded-2xl p-5',
          isWrong && 'animate-shake border-[var(--destructive-border)]'
        )}
      >
        <div className="mb-3 space-y-0.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Шаг 1 · выбери слово или конструкцию с ошибкой
          </p>
          <p className="text-[11px] text-muted-foreground">
            Нажми на соседнее слово, чтобы выделить сразу 2–3 слова подряд.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {drill.tokens.map((token, idx) => {
            const isSelected =
              selectedRange !== null && idx >= selectedRange.start && idx <= selectedRange.end;
            const isActualError = idx >= expectedStart && idx <= expectedEnd;
            let stateClasses = 'border-[var(--border-strong)] bg-background text-foreground hover:border-primary';
            if (result) {
              if (isActualError) {
                stateClasses =
                  'border-[var(--success)] bg-[var(--success-soft)] text-success-foreground';
              } else if (isSelected) {
                stateClasses =
                  'border-destructive bg-[var(--destructive-soft)] text-destructive-foreground';
              }
            } else if (isSelected) {
              stateClasses = 'border-destructive bg-destructive text-[var(--destructive-solid-fg)]';
            }

            return (
              <button
                key={`${token}-${idx}`}
                type="button"
                disabled={disabled}
                aria-pressed={isSelected}
                onClick={() => handleTokenClick(idx)}
                className={cn(
                  'pressable relative min-h-11 min-w-11 rounded-xl border px-3.5 text-base font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  stateClasses
                )}
              >
                {token}
                <HapticOverlay disabled={disabled} />
              </button>
            );
          })}
        </div>
      </Card>

      {selectedRange !== null && (
        <div className="animate-panel-in space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Шаг 2 · замена для «{selectedSpanText}»
          </p>
          <div className="grid grid-cols-3 gap-2">
            {drill.correctionOptions.map((option, idx) => {
              const active = selectedCorrection === option;
              return (
                <Button
                  key={option}
                  type="button"
                  variant={active ? 'default' : 'outline'}
                  disabled={disabled}
                  onClick={() => {
                    hapticsService.trigger('tap');
                    setSelectedCorrection(option);
                  }}
                  className="pressable min-h-12 rounded-xl px-2 text-sm font-semibold"
                >
                  <span className="truncate">{option}</span>
                  {!result && idx < 4 && <KeyHint label={String(idx + 1)} />}
                  <HapticOverlay disabled={disabled} />
                </Button>
              );
            })}
          </div>
        </div>
      )}

      {!result && (
        <div className="sticky bottom-0 -mx-4 border-t border-border bg-background/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe sm:-mx-6 sm:px-6">
          <Button
            type="button"
            size="xl"
            disabled={selectedRange === null || !selectedCorrection || disabled}
            onClick={() =>
              selectedRange !== null &&
              selectedCorrection &&
              onSubmit({
                type: 'error_spotting',
                tokenIndex: selectedRange.start,
                tokenEndIndex: selectedRange.end,
                correction: selectedCorrection,
              })
            }
            className="pressable min-h-13 w-full rounded-2xl text-[15px] font-semibold"
          >
            <span>Проверить</span>
            <KeyHint label="Enter" />
            <HapticOverlay disabled={selectedRange === null || !selectedCorrection || disabled} />
          </Button>
        </div>
      )}
    </div>
  );
}

function MicroTranslateRenderer({
  drill,
  disabled,
  result,
  hotkeyCommand,
  onSubmit,
}: {
  drill: MicroTranslateDrill;
  disabled: boolean;
  result: CheckResult | null;
  hotkeyCommand?: HotkeyCommand | null;
  onSubmit: (answer: DrillAnswer) => void;
}) {
  const [text, setText] = useState('');
  const lastHandledSeqRef = useRef<number>(0);
  const isWrong = Boolean(result && !result.isCorrect);

  useEffect(() => {
    if (!hotkeyCommand || hotkeyCommand.seq === lastHandledSeqRef.current) return;
    lastHandledSeqRef.current = hotkeyCommand.seq;
    if (disabled) return;
    if (hotkeyCommand.kind === 'submit' && text.trim()) {
      onSubmit({ type: 'micro_translate', text });
    }
  }, [hotkeyCommand, disabled, text, onSubmit]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || disabled) return;
    onSubmit({ type: 'micro_translate', text });
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat && text.trim() && !disabled) {
        onSubmit({ type: 'micro_translate', text });
      }
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Card className="rounded-2xl p-5">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Переведи на английский
        </div>
        <div className="mt-2 text-[19px] font-semibold leading-snug text-foreground">
          {drill.sourceRu}
        </div>
      </Card>

      <Textarea
        rows={2}
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleTextareaKeyDown}
        placeholder="Введи перевод на английском…"
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        className={cn(
          'rounded-2xl bg-card [&_textarea]:min-h-16 [&_textarea]:px-3.5 [&_textarea]:py-3 [&_textarea]:text-base [&_textarea]:leading-snug',
          isWrong && 'animate-shake border-destructive',
          result?.isCorrect && 'border-[var(--success)]'
        )}
      />

      {!result && (
        <div className="sticky bottom-0 -mx-4 border-t border-border bg-background/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe sm:-mx-6 sm:px-6">
          <Button
            type="button"
            size="xl"
            disabled={!text.trim() || disabled}
            onClick={() => text.trim() && !disabled && onSubmit({ type: 'micro_translate', text })}
            className="pressable min-h-13 w-full rounded-2xl text-[15px] font-semibold"
          >
            <span>Проверить</span>
            <KeyHint label="Enter" />
            <HapticOverlay disabled={!text.trim() || disabled} />
          </Button>
        </div>
      )}
    </form>
  );
}

export function DrillRenderer({
  drill,
  disabled,
  result,
  hotkeyCommand,
  onSubmit,
}: DrillRendererProps) {
  switch (drill.type) {
    case 'contrast_cloze':
      return (
        <ContrastClozeRenderer
          drill={drill}
          disabled={disabled}
          result={result}
          hotkeyCommand={hotkeyCommand}
          onSubmit={onSubmit}
        />
      );
    case 'morph_drill':
      return (
        <MorphDrillRenderer
          drill={drill}
          disabled={disabled}
          result={result}
          hotkeyCommand={hotkeyCommand}
          onSubmit={onSubmit}
        />
      );
    case 'tile_builder':
      return (
        <TileBuilderRenderer
          drill={drill}
          disabled={disabled}
          result={result}
          hotkeyCommand={hotkeyCommand}
          onSubmit={onSubmit}
        />
      );
    case 'error_spotting':
      return (
        <ErrorSpottingRenderer
          drill={drill}
          disabled={disabled}
          result={result}
          hotkeyCommand={hotkeyCommand}
          onSubmit={onSubmit}
        />
      );
    case 'micro_translate':
      return (
        <MicroTranslateRenderer
          drill={drill}
          disabled={disabled}
          result={result}
          hotkeyCommand={hotkeyCommand}
          onSubmit={onSubmit}
        />
      );
  }
}
