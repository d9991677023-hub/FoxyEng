import { useMemo, useState, type FormEvent } from 'react';
import type {
  ContrastClozeDrill,
  DrillTemplate,
  ErrorSpottingDrill,
  MicroTranslateDrill,
  MorphDrill,
  TileBuilderDrill,
} from '../../content/schemas';
import type { CheckResult, DiffToken, DrillAnswer } from '../../core/evaluator/checker';

interface DrillRendererProps {
  drill: DrillTemplate;
  disabled: boolean;
  result: CheckResult | null;
  onSubmit: (answer: DrillAnswer) => void;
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
    <div className="mt-2 flex flex-wrap gap-1.5">
      {diff.map((token, idx) => {
        if (token.status === 'equal') {
          return (
            <span
              key={`${token.text}-${idx}`}
              className="rounded-md bg-white/70 px-2 py-0.5 text-xs font-medium text-slate-800 dark:bg-slate-900/60 dark:text-slate-200"
            >
              {token.text}
            </span>
          );
        }
        if (token.status === 'missing') {
          return (
            <span
              key={`${token.text}-${idx}`}
              className="rounded-md border border-dashed border-emerald-500 bg-emerald-100/80 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
              title="Пропущенное слово"
            >
              + {token.text}
            </span>
          );
        }
        return (
          <span
            key={`${token.text}-${idx}`}
            className="rounded-md bg-rose-200/80 px-2 py-0.5 text-xs font-semibold text-rose-800 line-through dark:bg-rose-950/80 dark:text-rose-300"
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
  onSubmit,
}: {
  drill: ContrastClozeDrill;
  disabled: boolean;
  result: CheckResult | null;
  onSubmit: (answer: DrillAnswer) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedOpt = drill.options.find((o) => o.id === selectedId);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-lg font-semibold leading-relaxed dark:border-slate-800 dark:bg-slate-900/70">
        {drill.sentenceBefore}{' '}
        <span className="inline-block min-w-20 rounded-lg border-b-2 border-orange-500 bg-white px-2.5 py-0.5 text-center text-orange-600 dark:bg-slate-800 dark:text-orange-400">
          {selectedOpt ? selectedOpt.text : '___'}
        </span>{' '}
        {drill.sentenceAfter}
      </div>

      <div className="space-y-2.5">
        {drill.options.map((option) => {
          const isSelected = selectedId === option.id;
          let classes =
            'border-slate-200 bg-white text-slate-900 hover:border-orange-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100';
          if (result) {
            if (option.isCorrect) {
              classes =
                'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200';
            } else if (isSelected) {
              classes =
                'border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/50 dark:text-rose-200';
            } else {
              classes =
                'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-500';
            }
          } else if (isSelected) {
            classes =
              'border-orange-500 bg-orange-50 text-orange-900 dark:bg-orange-950/50 dark:text-orange-200';
          }

          return (
            <button
              key={option.id}
              type="button"
              disabled={disabled}
              onClick={() => setSelectedId(option.id)}
              className={`flex min-h-12 w-full flex-col rounded-2xl border p-3.5 text-left transition active:scale-[0.99] ${classes}`}
            >
              <span className="font-semibold">{option.text}</span>
              {result && (isSelected || option.isCorrect) && (
                <span className="mt-1 text-xs font-normal opacity-90">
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
        <button
          type="button"
          disabled={!selectedId || disabled}
          onClick={() => selectedId && onSubmit({ type: 'contrast_cloze', optionId: selectedId })}
          className="min-h-12 w-full rounded-2xl bg-orange-500 font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Проверить
        </button>
      )}
    </div>
  );
}

function MorphDrillRenderer({
  drill,
  disabled,
  result,
  onSubmit,
}: {
  drill: MorphDrill;
  disabled: boolean;
  result: CheckResult | null;
  onSubmit: (answer: DrillAnswer) => void;
}) {
  const [text, setText] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || disabled) return;
    onSubmit({ type: 'morph_drill', text });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {drill.instructionRu}
        </div>
        <div className="mt-1.5 text-lg font-semibold">{drill.sourceSentence}</div>
      </div>

      <input
        type="text"
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        placeholder="Напиши преобразованное предложение..."
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        className="min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 text-base outline-none focus:border-orange-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
      />

      {!result && (
        <button
          type="submit"
          disabled={!text.trim() || disabled}
          className="min-h-12 w-full rounded-2xl bg-orange-500 font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Проверить
        </button>
      )}
    </form>
  );
}

function TileBuilderRenderer({
  drill,
  disabled,
  result,
  onSubmit,
}: {
  drill: TileBuilderDrill;
  disabled: boolean;
  result: CheckResult | null;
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

  const selectedTiles = selectedKeys
    .map((key) => pool.find((p) => p.key === key))
    .filter((p): p is { key: string; text: string } => Boolean(p));

  const toggleSelect = (key: string) => {
    if (disabled) return;
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  return (
    <div className="space-y-4">
      <div className="min-h-20 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/60">
        {selectedTiles.length === 0 ? (
          <p className="py-3 text-center text-xs text-slate-400">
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
                className="min-h-10 rounded-xl bg-orange-500 px-3.5 text-sm font-semibold text-white shadow-sm active:scale-95 disabled:opacity-70"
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
              className={`min-h-11 rounded-xl border px-3.5 text-sm font-semibold transition active:scale-95 ${
                used
                  ? 'border-slate-200 bg-slate-100 text-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-700'
                  : 'border-slate-300 bg-white text-slate-800 shadow-xs hover:border-orange-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
              }`}
            >
              {tile.text}
            </button>
          );
        })}
      </div>

      {!result && (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={selectedKeys.length === 0 || disabled}
            onClick={() => setSelectedKeys([])}
            className="min-h-12 rounded-2xl border border-slate-300 px-4 text-sm font-semibold text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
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
            className="min-h-12 flex-1 rounded-2xl bg-orange-500 font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Проверить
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
  onSubmit,
}: {
  drill: ErrorSpottingDrill;
  disabled: boolean;
  result: CheckResult | null;
  onSubmit: (answer: DrillAnswer) => void;
}) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [selectedCorrection, setSelectedCorrection] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <p className="mb-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
          Шаг 1: нажми на слово с ошибкой
        </p>
        <div className="flex flex-wrap gap-2">
          {drill.tokens.map((token, idx) => {
            const isSelected = selectedIndex === idx;
            const isActualError = idx === drill.errorIndex;
            let classes =
              'border-slate-300 bg-white text-slate-900 hover:border-orange-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';
            if (result) {
              if (isActualError) {
                classes =
                  'border-emerald-500 bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200';
              } else if (isSelected) {
                classes =
                  'border-rose-500 bg-rose-100 text-rose-900 dark:bg-rose-950/70 dark:text-rose-200';
              }
            } else if (isSelected) {
              classes = 'border-rose-500 bg-rose-500 text-white';
            }

            return (
              <button
                key={`${token}-${idx}`}
                type="button"
                disabled={disabled}
                onClick={() => setSelectedIndex(idx)}
                className={`min-h-11 rounded-xl border px-3 text-base font-semibold transition active:scale-95 ${classes}`}
              >
                {token}
              </button>
            );
          })}
        </div>
      </div>

      {selectedIndex !== null && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Шаг 2: выбери правильную замену для «{drill.tokens[selectedIndex]}»
          </p>
          <div className="grid grid-cols-3 gap-2">
            {drill.correctionOptions.map((option) => {
              const active = selectedCorrection === option;
              return (
                <button
                  key={option}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSelectedCorrection(option)}
                  className={`min-h-11 rounded-xl border px-2 text-sm font-semibold transition ${
                    active
                      ? 'border-orange-500 bg-orange-500 text-white'
                      : 'border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!result && (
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
          className="min-h-12 w-full rounded-2xl bg-orange-500 font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Проверить
        </button>
      )}
    </div>
  );
}

function MicroTranslateRenderer({
  drill,
  disabled,
  result,
  onSubmit,
}: {
  drill: MicroTranslateDrill;
  disabled: boolean;
  result: CheckResult | null;
  onSubmit: (answer: DrillAnswer) => void;
}) {
  const [text, setText] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || disabled) return;
    onSubmit({ type: 'micro_translate', text });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Переведи на английский
        </div>
        <div className="mt-1.5 text-lg font-semibold">{drill.sourceRu}</div>
      </div>

      <input
        type="text"
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        placeholder="Введи перевод на английском..."
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        className="min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 text-base outline-none focus:border-orange-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
      />

      {!result && (
        <button
          type="submit"
          disabled={!text.trim() || disabled}
          className="min-h-12 w-full rounded-2xl bg-orange-500 font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Проверить
        </button>
      )}
    </form>
  );
}

export function DrillRenderer({ drill, disabled, result, onSubmit }: DrillRendererProps) {
  switch (drill.type) {
    case 'contrast_cloze':
      return (
        <ContrastClozeRenderer
          drill={drill}
          disabled={disabled}
          result={result}
          onSubmit={onSubmit}
        />
      );
    case 'morph_drill':
      return (
        <MorphDrillRenderer
          drill={drill}
          disabled={disabled}
          result={result}
          onSubmit={onSubmit}
        />
      );
    case 'tile_builder':
      return (
        <TileBuilderRenderer
          drill={drill}
          disabled={disabled}
          result={result}
          onSubmit={onSubmit}
        />
      );
    case 'error_spotting':
      return (
        <ErrorSpottingRenderer
          drill={drill}
          disabled={disabled}
          result={result}
          onSubmit={onSubmit}
        />
      );
    case 'micro_translate':
      return (
        <MicroTranslateRenderer
          drill={drill}
          disabled={disabled}
          result={result}
          onSubmit={onSubmit}
        />
      );
  }
}
