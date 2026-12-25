import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Play,
  RotateCcw,
  Search,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import {
  buildVerbTrainingSession,
  checkVerbContextAnswer,
  checkVerbFormsAnswer,
  collectIrregularVerbs,
  enqueueVerbRetry,
  filterVerbsByPattern,
  type VerbDrillPrompt,
  type VerbPatternFilter,
  type VerbTrainerMode,
} from '../../core/verbs/trainer';
import { SpeakButton } from '../audio/SpeakButton';
import { useAppStore } from '../../store/useAppStore';

const PATTERN_FILTERS: ReadonlyArray<{ id: VerbPatternFilter; label: string }> = [
  { id: 'ALL', label: 'Все' },
  { id: 'AAA', label: 'A-A-A' },
  { id: 'ABB', label: 'A-B-B' },
  { id: 'ABC', label: 'A-B-C' },
  { id: 'IAU', label: 'i-a-u' },
];

export function VerbsView() {
  const packs = useAppStore((s) => s.catalog.packs);
  const cards = useAppStore((s) => s.cards);
  const recordVerbResult = useAppStore((s) => s.recordVerbResult);

  const [pattern, setPattern] = useState<VerbPatternFilter>('ALL');
  const [mode, setMode] = useState<VerbTrainerMode>('forms');
  const [query, setQuery] = useState('');

  // Active training state
  const [queue, setQueue] = useState<VerbDrillPrompt[] | null>(null);
  const [index, setIndex] = useState(0);
  const [retryCounter, setRetryCounter] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [mistakeCount, setMistakeCount] = useState(0);

  const [inputV2, setInputV2] = useState('');
  const [inputV3, setInputV3] = useState('');
  const [inputContext, setInputContext] = useState('');
  const [feedback, setFeedback] = useState<{
    isCorrect: boolean;
    message: string;
    expected: string;
  } | null>(null);

  const allVerbs = useMemo(() => collectIrregularVerbs(packs), [packs]);
  const patternVerbs = useMemo(() => filterVerbsByPattern(allVerbs, pattern), [allVerbs, pattern]);
  const visibleVerbs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return patternVerbs;
    return patternVerbs.filter(
      (v) =>
        v.v1.toLowerCase().includes(q) ||
        v.v2.toLowerCase().includes(q) ||
        v.v3.toLowerCase().includes(q) ||
        v.lexeme.translationRu.toLowerCase().includes(q)
    );
  }, [patternVerbs, query]);

  const startTraining = () => {
    const session = buildVerbTrainingSession({
      verbs: allVerbs,
      cards,
      mode,
      pattern,
      limit: 8,
    });
    setQueue(session);
    setIndex(0);
    setRetryCounter(0);
    setCorrectCount(0);
    setMistakeCount(0);
    setInputV2('');
    setInputV3('');
    setInputContext('');
    setFeedback(null);
  };

  const exitTraining = () => {
    setQueue(null);
    setFeedback(null);
  };

  if (queue) {
    const current = queue[index];

    if (!current) {
      return (
        <section className="animate-panel-in surface-card rounded-3xl p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Trophy className="h-7 w-7" strokeWidth={1.9} />
          </div>
          <h2 className="mt-4 text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Тренировка глаголов завершена
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Карточки FSRS обновлены для {correctCount + mistakeCount} попыток.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2.5 text-sm">
            <div className="rounded-2xl bg-[var(--success-soft)] p-3.5">
              <div className="tabular-nums text-2xl font-bold text-[var(--success-text)]">
                {correctCount}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">верно</div>
            </div>
            <div className="rounded-2xl bg-[var(--danger-soft)] p-3.5">
              <div className="tabular-nums text-2xl font-bold text-[var(--danger-text)]">
                {mistakeCount}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">ошибок</div>
            </div>
          </div>
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={exitTraining}
              className="pressable btn-accent min-h-12 rounded-2xl text-sm font-semibold"
            >
              К списку глаголов
            </button>
            <button
              type="button"
              onClick={startTraining}
              className="pressable flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Ещё серия
            </button>
          </div>
        </section>
      );
    }

    const handleCheck = (event: FormEvent) => {
      event.preventDefault();
      if (feedback) return;

      if (current.mode === 'forms') {
        const res = checkVerbFormsAnswer(current.verb, inputV2, inputV3);
        const expected = `${current.verb.v1} — ${res.expectedV2} — ${res.expectedV3}`;
        setFeedback({
          isCorrect: res.isCorrect,
          expected,
          message: res.isCorrect
            ? 'Все формы названы верно.'
            : !res.v2Correct && !res.v3Correct
              ? `Проверь обе формы: ${expected}`
              : !res.v2Correct
                ? `Ошибка в V2: нужно ${res.expectedV2}.`
                : `Ошибка в V3: нужно ${res.expectedV3}.`,
        });
        if (!res.isCorrect) {
          setRetryCounter((c) => c + 1);
          setQueue((prev) => (prev ? enqueueVerbRetry(prev, current, retryCounter + 1) : prev));
          setMistakeCount((c) => c + 1);
        } else {
          setCorrectCount((c) => c + 1);
        }
        void recordVerbResult(current.verb.lexeme.id, res.isCorrect, 'forms', current.isRetry);
      } else {
        const res = checkVerbContextAnswer(current, inputContext);
        setFeedback({
          isCorrect: res.isCorrect,
          expected: res.expectedForm,
          message: res.isCorrect
            ? 'Точное попадание в нужную форму.'
            : `Нужна форма ${current.expectedTense?.toUpperCase()}: «${res.expectedForm}».`,
        });
        if (!res.isCorrect) {
          setRetryCounter((c) => c + 1);
          setQueue((prev) => (prev ? enqueueVerbRetry(prev, current, retryCounter + 1) : prev));
          setMistakeCount((c) => c + 1);
        } else {
          setCorrectCount((c) => c + 1);
        }
        void recordVerbResult(current.verb.lexeme.id, res.isCorrect, 'context', current.isRetry);
      }
    };

    const handleNext = () => {
      setIndex((i) => i + 1);
      setInputV2('');
      setInputV3('');
      setInputContext('');
      setFeedback(null);
    };

    const ratio = Math.min(1, (index + 1) / Math.max(1, queue.length));

    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={exitTraining}
            aria-label="Выйти из тренажёра"
            className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex-1">
            <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
              <span>{current.mode === 'forms' ? 'Три формы' : 'В контексте'}</span>
              <span className="tabular-nums text-[var(--text-muted)]">
                {index + 1} / {queue.length}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
              <div
                className="progress-fill h-full w-full rounded-full bg-[var(--accent)]"
                style={{ transform: `scaleX(${ratio})` }}
              />
            </div>
          </div>
        </div>

        <form
          key={`${current.verb.lexeme.id}-${index}`}
          onSubmit={handleCheck}
          className={`animate-item-in surface-card space-y-4 rounded-2xl p-5 ${
            feedback && !feedback.isCorrect ? 'animate-shake border-[var(--danger-border)]' : ''
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="surface-subtle rounded-md px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                  {current.verb.pattern}
                </span>
                {current.isRetry && (
                  <span className="rounded-md bg-[var(--warning-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warning-text)]">
                    Повтор
                  </span>
                )}
              </div>
              <h3 className="mt-2.5 text-[28px] font-bold leading-none tracking-tight text-[var(--text-primary)]">
                {current.verb.v1}
              </h3>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {current.verb.lexeme.translationRu}
                {current.verb.ipa ? ` • ${current.verb.ipa}` : ''}
              </p>
            </div>
            <SpeakButton
              text={`${current.verb.v1}. ${current.verb.v2}. ${current.verb.v3}.`}
              audioKey={current.verb.audioFormsKey}
              label="Озвучить три формы"
              compact
            />
          </div>

          {current.mode === 'forms' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                <span>V2 · Past Simple</span>
                <input
                  type="text"
                  value={inputV2}
                  disabled={Boolean(feedback)}
                  onChange={(e) => setInputV2(e.target.value)}
                  placeholder="broke"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="min-h-12 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-base text-[var(--text-primary)] outline-none focus:border-[var(--accent)] disabled:opacity-70"
                />
              </label>
              <label className="space-y-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                <span>V3 · Participle</span>
                <input
                  type="text"
                  value={inputV3}
                  disabled={Boolean(feedback)}
                  onChange={(e) => setInputV3(e.target.value)}
                  placeholder="broken"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="min-h-12 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-base text-[var(--text-primary)] outline-none focus:border-[var(--accent)] disabled:opacity-70"
                />
              </label>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="surface-subtle rounded-xl p-3.5">
                <div className="text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
                  {current.gapSentence}
                </div>
                <div className="mt-1 text-xs text-[var(--text-secondary)]">
                  {current.translationRu}
                </div>
              </div>
              <input
                type="text"
                value={inputContext}
                disabled={Boolean(feedback)}
                onChange={(e) => setInputContext(e.target.value)}
                placeholder="Введи V2 или V3…"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="min-h-12 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3.5 text-base text-[var(--text-primary)] outline-none focus:border-[var(--accent)] disabled:opacity-70"
              />
            </div>
          )}

          {!feedback ? (
            <button
              type="submit"
              disabled={
                current.mode === 'forms'
                  ? !inputV2.trim() || !inputV3.trim()
                  : !inputContext.trim()
              }
              className="pressable btn-accent min-h-12 w-full rounded-2xl text-[15px] font-semibold disabled:opacity-40"
            >
              Проверить
            </button>
          ) : (
            <div
              className={`animate-panel-in rounded-2xl p-3.5 text-xs ${
                feedback.isCorrect
                  ? 'bg-[var(--success-soft)] text-[var(--success-text)]'
                  : 'bg-[var(--danger-soft)] text-[var(--danger-text)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-sm font-bold">
                <span className="flex items-center gap-1.5">
                  {feedback.isCorrect ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--success)]" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-[var(--danger)]" />
                  )}
                  {feedback.isCorrect ? 'Верно' : 'Нужен повтор'}
                </span>
                <SpeakButton
                  text={`${current.verb.v1}. ${current.verb.v2}. ${current.verb.v3}.`}
                  audioKey={current.verb.audioFormsKey}
                  label="Озвучить три формы"
                  compact
                />
              </div>
              <p className="mt-1 text-[var(--text-primary)]/90">{feedback.message}</p>
              <button
                type="button"
                onClick={handleNext}
                className={`pressable mt-3 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold ${
                  feedback.isCorrect
                    ? 'bg-[var(--success)] text-[var(--success-fg)]'
                    : 'bg-[var(--danger)] text-[var(--danger-fg)]'
                }`}
              >
                Далее
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Mode & Launch card */}
      <section className="surface-card space-y-3 rounded-2xl p-4">
        <div>
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Быстрая тренировка</h2>
          <p className="tabular-nums text-xs text-[var(--text-secondary)]">
            Доступно глаголов: {patternVerbs.length} • серия по 8 шт.
          </p>
        </div>

        <div className="surface-subtle grid grid-cols-2 gap-1 rounded-xl p-1">
          {([
            { id: 'forms', label: 'Три формы (V2/V3)' },
            { id: 'context', label: 'В контексте' },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`pressable min-h-11 rounded-lg px-2 text-xs font-semibold ${
                mode === item.id
                  ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={patternVerbs.length === 0}
          onClick={startTraining}
          className="pressable btn-accent flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold disabled:opacity-40"
        >
          <Play className="h-4 w-4 fill-current" />
          Тренировать 3 минуты
        </button>
      </section>

      {/* Pattern filter pills */}
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {PATTERN_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setPattern(f.id)}
            className={`pressable min-h-11 shrink-0 rounded-full px-4 text-xs font-semibold ${
              pattern === f.id
                ? 'bg-[var(--text-primary)] text-[var(--surface-card)]'
                : 'border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Search */}
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Найти глагол (V1, V2, V3 или перевод)…"
          className="min-h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
        />
      </label>

      {/* Flattened reference table with hairline dividers */}
      <div className="surface-card divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl">
        {visibleVerbs.map((verb) => (
          <div
            key={verb.v1}
            className="flex items-center justify-between gap-2 px-4 py-2.5"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-1.5 text-[15px] font-bold">
                <span className="text-[var(--text-primary)]">{verb.v1}</span>
                <span className="text-[var(--text-muted)]">·</span>
                <span className="text-[var(--info-text)]">{verb.v2}</span>
                <span className="text-[var(--text-muted)]">·</span>
                <span className="text-[var(--accent-soft-text)]">{verb.v3}</span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--text-secondary)]">
                <span>{verb.lexeme.translationRu}</span>
                {verb.ipa && <span className="text-[var(--text-muted)]">{verb.ipa}</span>}
                <span className="surface-subtle rounded px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                  {verb.pattern}
                </span>
              </div>
            </div>
            <SpeakButton
              text={`${verb.v1}. ${verb.v2}. ${verb.v3}.`}
              audioKey={verb.audioFormsKey}
              label={`Озвучить ${verb.v1}, ${verb.v2}, ${verb.v3}`}
              compact
            />
          </div>
        ))}
      </div>
    </div>
  );
}
