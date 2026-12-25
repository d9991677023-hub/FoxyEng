import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  ContrastClozeDrill,
  DrillTemplate,
  ErrorSpottingDrill,
  MicroTranslateDrill,
  MorphDrill,
  TileBuilderDrill,
} from '../../content/schemas';
import type { CheckResult, DiffToken, DrillAnswer } from '../../core/evaluator/checker';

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
              className="rounded-lg bg-[var(--surface-card)] px-2 py-1 text-xs font-medium text-[var(--text-primary)]"
            >
              {token.text}
            </span>
          );
        }
        if (token.status === 'missing') {
          return (
            <span
              key={`${token.text}-${idx}`}
              className="rounded-lg border border-dashed border-[var(--success)] bg-[var(--success-soft)] px-2 py-1 text-xs font-semibold text-[var(--success-text)]"
              title="Пропущенное слово"
            >
              + {token.text}
            </span>
          );
        }
        return (
          <span
            key={`${token.text}-${idx}`}
            className="rounded-lg bg-[var(--surface-card)] px-2 py-1 text-xs font-semibold text-[var(--danger-text)] line-through decoration-2"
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
  const selectedOpt = drill.options.find((o) => o.id === selectedId);
  const isWrong = Boolean(result && !result.isCorrect);

  useEffect(() => {
    if (!hotkeyCommand || disabled) return;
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
      <div
        className={`surface-card rounded-2xl p-5 text-[19px] font-semibold leading-relaxed text-[var(--text-primary)] ${
          isWrong ? 'animate-shake border-[var(--danger-border)]' : ''
        }`}
      >
        {drill.sentenceBefore}{' '}
        <span
          className={`inline-block min-w-24 rounded-lg px-2.5 py-0.5 text-center underline decoration-2 underline-offset-4 transition-colors duration-150 ${
            result
              ? result.isCorrect
                ? 'bg-[var(--success-soft)] text-[var(--success-text)] decoration-[var(--success)]'
                : 'bg-[var(--danger-soft)] text-[var(--danger-text)] decoration-[var(--danger)]'
              : 'bg-[var(--accent-soft)] text-[var(--accent-soft-text)] decoration-[var(--accent)]'
          }`}
        >
          {selectedOpt ? selectedOpt.text : '___'}
        </span>{' '}
        {drill.sentenceAfter}
      </div>

      <div className="space-y-2.5">
        {drill.options.map((option, idx) => {
          const isSelected = selectedId === option.id;
          let classes =
            'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--accent-border)]';
          if (result) {
            if (option.isCorrect) {
              classes =
                'border-[var(--success)] bg-[var(--success-soft)] text-[var(--success-text)]';
            } else if (isSelected) {
              classes =
                'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger-text)]';
            } else {
              classes =
                'border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 text-[var(--text-muted)]';
            }
          } else if (isSelected) {
            classes =
              'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-soft-text)]';
          }

          return (
            <button
              key={option.id}
              type="button"
              disabled={disabled}
              onClick={() => setSelectedId(option.id)}
              className={`pressable flex min-h-13 w-full flex-col justify-center rounded-2xl border px-4 py-3 text-left ${classes}`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[15px] font-semibold">{option.text}</span>
                {!result && idx < 4 && <KeyHint label={String(idx + 1)} />}
              </div>
              {result && (isSelected || option.isCorrect) && (
                <span className="mt-1.5 text-xs font-normal leading-relaxed text-[var(--text-primary)]/90">
                  {option.isCorrect && !isSelected
                    ? `Правильный вариант: ${option.explanationRu.replace(/^Верно!\s*/i, '')}`
                    : option.explanationRu}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!result && (
        <div className="sticky bottom-0 -mx-4 border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)]/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe">
          <button
            type="button"
            disabled={!selectedId || disabled}
            onClick={() => selectedId && onSubmit({ type: 'contrast_cloze', optionId: selectedId })}
            className="pressable btn-accent flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>Проверить</span>
            <KeyHint label="Enter" />
          </button>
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
  const isWrong = Boolean(result && !result.isCorrect);

  useEffect(() => {
    if (!hotkeyCommand || disabled) return;
    if (hotkeyCommand.kind === 'submit' && text.trim()) {
      onSubmit({ type: 'morph_drill', text });
    }
  }, [hotkeyCommand, disabled, text, onSubmit]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || disabled) return;
    onSubmit({ type: 'morph_drill', text });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="surface-card rounded-2xl p-5">
        <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          {drill.instructionRu}
        </div>
        <div className="mt-2 text-[19px] font-semibold leading-snug text-[var(--text-primary)]">
          {drill.sourceSentence}
        </div>
      </div>

      <input
        type="text"
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        placeholder="Напиши преобразованное предложение…"
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        className={`min-h-13 w-full rounded-2xl border bg-[var(--surface-card)] px-4 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-colors duration-150 disabled:opacity-75 ${
          isWrong
            ? 'animate-shake border-[var(--danger)]'
            : result?.isCorrect
              ? 'border-[var(--success)]'
              : 'border-[var(--border-strong)] focus:border-[var(--accent)]'
        }`}
      />

      {!result && (
        <div className="sticky bottom-0 -mx-4 border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)]/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe">
          <button
            type="submit"
            disabled={!text.trim() || disabled}
            className="pressable btn-accent flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>Проверить</span>
            <KeyHint label="Enter" />
          </button>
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
  const isWrong = Boolean(result && !result.isCorrect);

  const selectedTiles = selectedKeys
    .map((key) => pool.find((p) => p.key === key))
    .filter((p): p is { key: string; text: string } => Boolean(p));

  useEffect(() => {
    if (!hotkeyCommand || disabled) return;
    if (hotkeyCommand.kind === 'submit' && selectedTiles.length > 0) {
      onSubmit({
        type: 'tile_builder',
        tokens: selectedTiles.map((t) => t.text),
      });
    }
  }, [hotkeyCommand, disabled, selectedTiles, onSubmit]);

  const toggleSelect = (key: string) => {
    if (disabled) return;
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  return (
    <div className="space-y-5">
      <div
        className={`min-h-24 rounded-2xl border-2 border-dashed p-3.5 transition-colors duration-150 ${
          isWrong
            ? 'animate-shake border-[var(--danger)] bg-[var(--danger-soft)]/50'
            : result?.isCorrect
              ? 'border-[var(--success)] bg-[var(--success-soft)]/50'
              : 'border-[var(--border-strong)] bg-[var(--surface-subtle)]/70'
        }`}
      >
        {selectedTiles.length === 0 ? (
          <p className="py-5 text-center text-xs font-medium text-[var(--text-muted)]">
            Нажимай на слова ниже, чтобы собрать фразу
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {selectedTiles.map((tile) => (
              <button
                key={tile.key}
                type="button"
                disabled={disabled}
                onClick={() => toggleSelect(tile.key)}
                className="pressable animate-tile-in btn-accent min-h-11 rounded-xl px-3.5 text-[15px] font-semibold disabled:opacity-80"
              >
                {tile.text}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {pool.map((tile) => {
          const used = selectedKeys.includes(tile.key);
          return (
            <button
              key={tile.key}
              type="button"
              disabled={disabled || used}
              onClick={() => toggleSelect(tile.key)}
              className={`pressable min-h-11 rounded-xl border px-3.5 text-[15px] font-semibold ${
                used
                  ? 'border-dashed border-[var(--border-subtle)] bg-[var(--surface-subtle)]/50 text-transparent opacity-50'
                  : 'border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[var(--accent)]'
              }`}
            >
              {tile.text}
            </button>
          );
        })}
      </div>

      {!result && (
        <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)]/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe">
          <button
            type="button"
            disabled={selectedKeys.length === 0 || disabled}
            onClick={() => setSelectedKeys([])}
            className="pressable min-h-13 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-4 text-sm font-semibold text-[var(--text-secondary)] disabled:opacity-40"
          >
            Сброс
          </button>
          <button
            type="button"
            disabled={selectedTiles.length === 0 || disabled}
            onClick={() =>
              onSubmit({
                type: 'tile_builder',
                tokens: selectedTiles.map((t) => t.text),
              })
            }
            className="pressable btn-accent flex min-h-13 flex-1 items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>Проверить</span>
            <KeyHint label="Enter" />
          </button>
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
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [selectedCorrection, setSelectedCorrection] = useState<string | null>(null);
  const isWrong = Boolean(result && !result.isCorrect);

  useEffect(() => {
    if (!hotkeyCommand || disabled) return;
    if (
      hotkeyCommand.kind === 'select_option' &&
      hotkeyCommand.optionNumber &&
      selectedIndex !== null
    ) {
      const option = drill.correctionOptions[hotkeyCommand.optionNumber - 1];
      if (option) {
        setSelectedCorrection(option);
      }
    } else if (hotkeyCommand.kind === 'submit' && selectedIndex !== null && selectedCorrection) {
      onSubmit({
        type: 'error_spotting',
        tokenIndex: selectedIndex,
        correction: selectedCorrection,
      });
    }
  }, [hotkeyCommand, disabled, selectedIndex, selectedCorrection, drill.correctionOptions, onSubmit]);

  return (
    <div className="space-y-5">
      <div
        className={`surface-card rounded-2xl p-5 ${
          isWrong ? 'animate-shake border-[var(--danger-border)]' : ''
        }`}
      >
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Шаг 1 · нажми на слово с ошибкой
        </p>
        <div className="flex flex-wrap gap-2">
          {drill.tokens.map((token, idx) => {
            const isSelected = selectedIndex === idx;
            const isActualError = idx === drill.errorIndex;
            let classes =
              'border-[var(--border-strong)] bg-[var(--surface-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)]';
            if (result) {
              if (isActualError) {
                classes =
                  'border-[var(--success)] bg-[var(--success-soft)] text-[var(--success-text)]';
              } else if (isSelected) {
                classes =
                  'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger-text)]';
              }
            } else if (isSelected) {
              classes = 'border-[var(--danger)] bg-[var(--danger)] text-[var(--danger-fg)]';
            }

            return (
              <button
                key={`${token}-${idx}`}
                type="button"
                disabled={disabled}
                onClick={() => setSelectedIndex(idx)}
                className={`pressable min-h-11 rounded-xl border px-3.5 text-base font-semibold ${classes}`}
              >
                {token}
              </button>
            );
          })}
        </div>
      </div>

      {selectedIndex !== null && (
        <div className="animate-panel-in space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Шаг 2 · замена для «{drill.tokens[selectedIndex]}»
          </p>
          <div className="grid grid-cols-3 gap-2">
            {drill.correctionOptions.map((option, idx) => {
              const active = selectedCorrection === option;
              return (
                <button
                  key={option}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSelectedCorrection(option)}
                  className={`pressable flex min-h-12 items-center justify-center gap-1.5 rounded-xl border px-2 text-sm font-semibold ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--text-primary)]'
                  }`}
                >
                  <span className="truncate">{option}</span>
                  {!result && idx < 4 && <KeyHint label={String(idx + 1)} />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!result && (
        <div className="sticky bottom-0 -mx-4 border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)]/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe">
          <button
            type="button"
            disabled={selectedIndex === null || !selectedCorrection || disabled}
            onClick={() =>
              selectedIndex !== null &&
              selectedCorrection &&
              onSubmit({
                type: 'error_spotting',
                tokenIndex: selectedIndex,
                correction: selectedCorrection,
              })
            }
            className="pressable btn-accent flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>Проверить</span>
            <KeyHint label="Enter" />
          </button>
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
  const isWrong = Boolean(result && !result.isCorrect);

  useEffect(() => {
    if (!hotkeyCommand || disabled) return;
    if (hotkeyCommand.kind === 'submit' && text.trim()) {
      onSubmit({ type: 'micro_translate', text });
    }
  }, [hotkeyCommand, disabled, text, onSubmit]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || disabled) return;
    onSubmit({ type: 'micro_translate', text });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="surface-card rounded-2xl p-5">
        <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Переведи на английский
        </div>
        <div className="mt-2 text-[19px] font-semibold leading-snug text-[var(--text-primary)]">
          {drill.sourceRu}
        </div>
      </div>

      <input
        type="text"
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        placeholder="Введи перевод на английском…"
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        className={`min-h-13 w-full rounded-2xl border bg-[var(--surface-card)] px-4 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-colors duration-150 disabled:opacity-75 ${
          isWrong
            ? 'animate-shake border-[var(--danger)]'
            : result?.isCorrect
              ? 'border-[var(--success)]'
              : 'border-[var(--border-strong)] focus:border-[var(--accent)]'
        }`}
      />

      {!result && (
        <div className="sticky bottom-0 -mx-4 border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)]/95 px-4 pb-4 pt-3 backdrop-blur-md pb-safe">
          <button
            type="submit"
            disabled={!text.trim() || disabled}
            className="pressable btn-accent flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>Проверить</span>
            <KeyHint label="Enter" />
          </button>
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
