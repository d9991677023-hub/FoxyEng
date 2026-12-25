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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardPanel } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress, ProgressIndicator, ProgressTrack } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTab } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import {
  buildVerbTrainingSession,
  checkVerbContextAnswer,
  checkVerbFormsAnswer,
  collectIrregularVerbs,
  enqueueVerbRetry,
  filterVerbsByPattern,
  hasContextGapExample,
  type IrregularVerbItem,
  type VerbDrillPrompt,
  type VerbPatternFilter,
  type VerbTrainerMode,
} from '@/core/verbs/trainer';
import { hapticsService } from '@/core/feedback/hapticsService';
import { SpeakButton } from '@/features/audio/SpeakButton';
import { useAppStore } from '@/store/useAppStore';

const PATTERN_FILTERS: ReadonlyArray<{ id: VerbPatternFilter; label: string }> = [
  { id: 'ALL', label: 'Все' },
  { id: 'AAA', label: 'A-A-A' },
  { id: 'ABB', label: 'A-B-B' },
  { id: 'ABC', label: 'A-B-C' },
  { id: 'IAU', label: 'i-a-u' },
  { id: 'OTHER', label: 'A-B-A / др.' },
];

const PATTERN_LABELS: Readonly<Record<IrregularVerbItem['pattern'], string>> = {
  AAA: 'A-A-A',
  ABB: 'A-B-B',
  ABC: 'A-B-C',
  IAU: 'i-a-u',
  OTHER: 'A-B-A / др.',
};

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
  const trainableVerbsCount = useMemo(
    () => (mode === 'context' ? patternVerbs.filter(hasContextGapExample).length : patternVerbs.length),
    [mode, patternVerbs]
  );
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
        <Card className="animate-panel-in rounded-3xl p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-primary">
            <Trophy className="h-7 w-7" strokeWidth={1.9} />
          </div>
          <h2 className="mt-4 text-xl font-bold tracking-tight text-foreground">
            Тренировка глаголов завершена
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Карточки FSRS обновлены для {correctCount + mistakeCount} попыток.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2.5 text-sm">
            <div className="rounded-2xl bg-[var(--success-soft)] p-3.5">
              <div className="tabular-nums text-2xl font-bold text-success-foreground">
                {correctCount}
              </div>
              <div className="text-xs text-muted-foreground">верно</div>
            </div>
            <div className="rounded-2xl bg-[var(--destructive-soft)] p-3.5">
              <div className="tabular-nums text-2xl font-bold text-destructive-foreground">
                {mistakeCount}
              </div>
              <div className="text-xs text-muted-foreground">ошибок</div>
            </div>
          </div>
          <div className="mt-5 flex flex-col gap-2.5">
            <Button
              size="lg"
              onClick={exitTraining}
              className="pressable min-h-12 rounded-2xl text-sm font-semibold"
            >
              К списку глаголов
            </Button>
            <Button
              variant="outline"
              onClick={startTraining}
              className="pressable min-h-11 rounded-2xl text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Ещё серия
            </Button>
          </div>
        </Card>
      );
    }

    const handleCheck = (event: FormEvent) => {
      event.preventDefault();
      if (feedback) return;

      if (current.mode === 'forms') {
        const res = checkVerbFormsAnswer(current.verb, inputV2, inputV3);
        hapticsService.trigger(res.isCorrect ? 'success' : 'error');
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
        hapticsService.trigger(res.isCorrect ? 'success' : 'error');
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
      hapticsService.trigger('tap');
      setIndex((i) => i + 1);
      setInputV2('');
      setInputV3('');
      setInputContext('');
      setFeedback(null);
    };

    const pct = Math.min(100, Math.round(((index + 1) / Math.max(1, queue.length)) * 100));

    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon-xl"
            onClick={exitTraining}
            aria-label="Выйти из тренажёра"
            className="pressable shrink-0 rounded-xl"
          >
            <X className="h-5 w-5" />
          </Button>
          <Progress value={pct} className="min-w-0 flex-1 gap-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>{current.mode === 'forms' ? 'Три формы' : 'В контексте'}</span>
              <span className="tabular-nums">
                {index + 1} / {queue.length}
              </span>
            </div>
            <ProgressTrack className="h-2 bg-muted">
              <ProgressIndicator className="rounded-full bg-primary" />
            </ProgressTrack>
          </Progress>
        </div>

        <Card
          className={cn(
            'animate-item-in rounded-2xl',
            feedback && !feedback.isCorrect && 'animate-shake border-[var(--destructive-border)]'
          )}
        >
          <form key={`${current.verb.lexeme.id}-${index}`} onSubmit={handleCheck} className="space-y-4 p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <Badge variant="secondary" className="font-semibold">
                    {PATTERN_LABELS[current.verb.pattern]}
                  </Badge>
                  {current.isRetry && (
                    <Badge variant="warning" className="font-semibold">
                      Повтор
                    </Badge>
                  )}
                </div>
                <h3 className="mt-2.5 text-[28px] font-bold leading-none tracking-tight text-foreground">
                  {current.verb.v1}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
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
                <label className="space-y-1.5 text-xs font-semibold text-muted-foreground">
                  <span>V2 · Past Simple</span>
                  <Input
                    type="text"
                    size="lg"
                    value={inputV2}
                    disabled={Boolean(feedback)}
                    onChange={(e) => setInputV2(e.target.value)}
                    placeholder="V2…"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="rounded-xl bg-background [&_input]:min-h-12 [&_input]:text-base"
                  />
                </label>
                <label className="space-y-1.5 text-xs font-semibold text-muted-foreground">
                  <span>V3 · Participle</span>
                  <Input
                    type="text"
                    size="lg"
                    value={inputV3}
                    disabled={Boolean(feedback)}
                    onChange={(e) => setInputV3(e.target.value)}
                    placeholder="V3…"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="rounded-xl bg-background [&_input]:min-h-12 [&_input]:text-base"
                  />
                </label>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl bg-muted p-3.5">
                  <div className="text-[15px] font-semibold leading-snug text-foreground">
                    {current.gapSentence}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{current.translationRu}</div>
                </div>
                <Input
                  type="text"
                  size="lg"
                  value={inputContext}
                  disabled={Boolean(feedback)}
                  onChange={(e) => setInputContext(e.target.value)}
                  placeholder="Введи V2 или V3…"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="rounded-xl bg-background [&_input]:min-h-12 [&_input]:text-base"
                />
              </div>
            )}

            {!feedback ? (
              <Button
                type="submit"
                size="lg"
                disabled={
                  current.mode === 'forms'
                    ? !inputV2.trim() || !inputV3.trim()
                    : !inputContext.trim()
                }
                className="pressable min-h-12 w-full rounded-2xl text-[15px] font-semibold"
              >
                Проверить
              </Button>
            ) : (
              <div
                className={cn(
                  'animate-panel-in rounded-2xl p-3.5 text-xs',
                  feedback.isCorrect
                    ? 'bg-[var(--success-soft)] text-success-foreground'
                    : 'bg-[var(--destructive-soft)] text-destructive-foreground'
                )}
              >
                <div className="flex items-center justify-between gap-2 text-sm font-bold">
                  <span className="flex items-center gap-1.5">
                    {feedback.isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--success)]" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0 text-destructive" />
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
                <p className="mt-1 text-foreground/90">{feedback.message}</p>
                <Button
                  type="button"
                  size="lg"
                  onClick={handleNext}
                  className={cn(
                    'pressable mt-3 min-h-12 w-full rounded-xl text-sm font-semibold',
                    feedback.isCorrect
                      ? 'border-[var(--success)] bg-[var(--success)] text-[var(--success-solid-fg)] hover:bg-[var(--success)]/90'
                      : 'border-destructive bg-destructive text-[var(--destructive-solid-fg)] hover:bg-destructive/90'
                  )}
                >
                  Далее
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </form>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="rounded-2xl">
        <CardPanel className="space-y-3 p-4">
          <div>
            <h2 className="text-sm font-bold text-foreground">Быстрая тренировка</h2>
            <p className="tabular-nums text-xs text-muted-foreground">
              Доступно глаголов: {trainableVerbsCount} • серия по {Math.min(8, Math.max(1, trainableVerbsCount))} шт.
            </p>
          </div>

          <Tabs
            value={mode}
            onValueChange={(value) => {
              if (value === 'forms' || value === 'context') setMode(value);
            }}
          >
            <TabsList className="grid w-full grid-cols-2 rounded-xl p-1">
              <TabsTab value="forms" className="min-h-11 rounded-lg text-xs font-semibold">
                Три формы (V2/V3)
              </TabsTab>
              <TabsTab value="context" className="min-h-11 rounded-lg text-xs font-semibold">
                В контексте
              </TabsTab>
            </TabsList>
          </Tabs>

          {mode === 'context' && trainableVerbsCount === 0 && (
            <p className="rounded-xl bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              Для выбранного фильтра нет контекстных примеров. Выбери «Все» или включи пак «Неправильные глаголы».
            </p>
          )}

          <Button
            size="lg"
            disabled={trainableVerbsCount === 0}
            onClick={startTraining}
            className="pressable min-h-12 w-full rounded-2xl text-sm font-semibold"
          >
            <Play className="h-4 w-4 fill-current" />
            Тренировать 3 минуты
          </Button>
        </CardPanel>
      </Card>

      {/* Pattern filter pills */}
      <div className="flex flex-wrap gap-1.5">
        {PATTERN_FILTERS.map((f) => (
          <Button
            key={f.id}
            type="button"
            variant={pattern === f.id ? 'default' : 'outline'}
            onClick={() => setPattern(f.id)}
            className={cn(
              'pressable min-h-11 shrink-0 rounded-full px-3.5 text-xs font-semibold',
              pattern === f.id &&
                'border-foreground bg-foreground text-background hover:bg-foreground/90 dark:bg-foreground dark:text-background'
            )}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {/* Search */}
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          size="lg"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Поиск: V1, V2, V3 или перевод…"
          className="rounded-2xl bg-card [&_input]:min-h-11 [&_input]:pl-9"
        />
      </label>

      {/* Reference list */}
      <Card className="divide-y divide-border overflow-hidden rounded-2xl">
        {visibleVerbs.map((verb) => (
          <div key={verb.v1} className="flex items-center justify-between gap-2 px-4 py-2.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-1.5 text-[15px] font-bold">
                <span className="text-foreground">{verb.v1}</span>
                <span className="text-muted-foreground">·</span>
                <span className="text-info-foreground">{verb.v2}</span>
                <span className="text-muted-foreground">·</span>
                <span className="text-[var(--primary-soft-foreground)]">{verb.v3}</span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <span>{verb.lexeme.translationRu}</span>
                {verb.ipa && <span className="opacity-75">{verb.ipa}</span>}
                <Badge variant="secondary" size="sm" className="font-semibold">
                  {PATTERN_LABELS[verb.pattern]}
                </Badge>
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
      </Card>
    </div>
  );
}
