import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Compass,
  HelpCircle,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardPanel } from '@/components/ui/card';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Progress, ProgressIndicator, ProgressTrack } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { Mascot } from '@/components/Mascot';
import {
  buildSelfAssessmentSummary,
  evaluatePlacement,
  getNextPlacementStep,
  getSelfAssessmentPreset,
  SELF_ASSESSMENT_PRESETS,
  type PlacementAnswer,
  type PlacementTier,
  type SelfAssessmentLevelId,
} from '@/core/placement/evaluator';
import { SESSION_LENGTH_PRESETS, type SessionLength } from '@/core/session/builder';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

type FlowStep = 'welcome' | 'diagnostic' | 'result';

const TIER_TITLES_RU: Record<PlacementTier, string> = {
  A2: 'База (A2)',
  B1: 'Средний (B1)',
  B2: 'Продвинутый (B2)',
};

const RHYTHM_OPTIONS: readonly SessionLength[] = ['quick', 'standard', 'deep'];

export function PlacementFlow() {
  const placementMode = useAppStore((s) => s.placementMode);
  const settings = useAppStore((s) => s.settings);
  const packRegistry = useAppStore((s) => s.packRegistry);
  const isSwitchingPacks = useAppStore((s) => s.isSwitchingPacks);
  const closePlacement = useAppStore((s) => s.closePlacement);
  const skipOnboarding = useAppStore((s) => s.skipOnboarding);
  const applyPlacementPlan = useAppStore((s) => s.applyPlacementPlan);

  const isFirstTimeOnboarding = !settings.onboardingCompleted;

  const [step, setStep] = useState<FlowStep>(
    placementMode === 'diagnostic' ? 'diagnostic' : 'welcome'
  );
  const [selectedPreset, setSelectedPreset] = useState<SelfAssessmentLevelId>('a2');
  const [selectedRhythm, setSelectedRhythm] = useState<SessionLength>(settings.sessionLength);
  const [answers, setAnswers] = useState<PlacementAnswer[]>([]);
  const [customPackIds, setCustomPackIds] = useState<string[]>([]);
  const [mistakesOpen, setMistakesOpen] = useState(true);
  const [showAllPacks, setShowAllPacks] = useState(false);

  const nextStep = useMemo(() => getNextPlacementStep(answers), [answers]);
  const evaluation = useMemo(
    () => (step === 'result' ? evaluatePlacement(answers) : null),
    [step, answers]
  );

  // Инициализируем выбранные паки при переходе на экран результатов
  useEffect(() => {
    if (step === 'result' && evaluation) {
      setCustomPackIds(evaluation.recommendedPackIds);
      setMistakesOpen(evaluation.mistakes.length > 0);
    }
  }, [step, evaluation]);

  const handleExit = () => {
    if (isFirstTimeOnboarding) {
      void skipOnboarding();
    } else {
      closePlacement();
    }
  };

  const handleStartDiagnostic = () => {
    setAnswers([]);
    setStep('diagnostic');
  };

  const handleAnswer = useCallback(
    (selectedOptionId: string | null) => {
      const currentQuestion = nextStep.nextQuestion;
      if (!currentQuestion) return;

      const updated = [...answers, { questionId: currentQuestion.id, selectedOptionId }];
      const after = getNextPlacementStep(updated);
      setAnswers(updated);
      if (after.done) {
        setStep('result');
      }
    },
    [answers, nextStep.nextQuestion]
  );

  const handleStepBackQuestion = () => {
    if (answers.length === 0) {
      if (placementMode === 'diagnostic') {
        handleExit();
      } else {
        setStep('welcome');
      }
      return;
    }
    setAnswers((prev) => prev.slice(0, -1));
  };

  // Клавиатурные шорткаты 1-3 + 0 («Не знаю») во время диагностики на десктопе
  useEffect(() => {
    if (step !== 'diagnostic' || !nextStep.nextQuestion) return;
    const question = nextStep.nextQuestion;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (event.key >= '1' && event.key <= '9') {
        const idx = Number(event.key) - 1;
        const opt = question.options[idx];
        if (opt) {
          event.preventDefault();
          handleAnswer(opt.id);
        }
      } else if (event.key === '0') {
        event.preventDefault();
        handleAnswer(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, nextStep.nextQuestion, handleAnswer]);

  const handleToggleCustomPack = (packId: string) => {
    setCustomPackIds((prev) => {
      if (prev.includes(packId)) {
        if (prev.length <= 1) return prev; // минимум 1 пак должен остаться включённым
        return prev.filter((id) => id !== packId);
      }
      return [...prev, packId];
    });
  };

  const handleApplySelfAssessment = async (
    nextAction: 'today' | 'start_session' | 'open_weak_theory'
  ) => {
    const preset = getSelfAssessmentPreset(selectedPreset);
    const summary = buildSelfAssessmentSummary(selectedPreset);
    await applyPlacementPlan({
      activePackIds: [...preset.packIds],
      sessionLength: selectedRhythm,
      summary,
      nextAction,
    });
  };

  const handleApplyDiagnosticResult = async (
    nextAction: 'today' | 'start_session' | 'open_weak_theory'
  ) => {
    if (!evaluation) return;
    await applyPlacementPlan({
      activePackIds: customPackIds.length > 0 ? customPackIds : evaluation.recommendedPackIds,
      sessionLength: selectedRhythm,
      summary: {
        completedAt: evaluation.completedAt,
        source: evaluation.source,
        recommendedLevel: evaluation.recommendedLevel,
        stoppedEarlyAt: evaluation.stoppedEarlyAt,
        tierScores: evaluation.tierScores,
        recommendedPackIds:
          customPackIds.length > 0 ? customPackIds : evaluation.recommendedPackIds,
        weakGrammarNodeIds: evaluation.weakGrammarNodeIds,
        primaryWeakGrammarNodeId: evaluation.primaryWeakGrammarNodeId,
      },
      nextAction,
    });
  };

  // ==================== STEP 1: WELCOME & SELF-ASSESSMENT ====================
  if (step === 'welcome') {
    const activePreset = getSelfAssessmentPreset(selectedPreset);

    return (
      <div className="animate-item-in flex flex-1 flex-col gap-4 pb-6">
        <div className="flex items-center justify-between gap-2">
          <Badge className="bg-[var(--primary-soft)] font-semibold text-[var(--primary-soft-foreground)]">
            Настройка маршрута
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleExit}
            className="pressable min-h-11 rounded-xl px-3 text-xs font-medium text-muted-foreground"
          >
            {isFirstTimeOnboarding ? 'Пропустить' : 'Закрыть'}
            <X className="h-4 w-4" />
          </Button>
        </div>

        <section className="flex items-center gap-3.5 rounded-2xl border border-border bg-card p-4">
          <Mascot mood="idle" size="md" alt="FoxyEng" className="shrink-0" />
          <div className="min-w-0">
            <h1 className="text-xl font-bold leading-tight tracking-tight text-foreground">
              Подберём твой уровень за минуту
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              В FoxyEng 10 паков от A2 до B2. Пройди короткий тест или оцени силы сам — мы включим
              нужные темы без перегруза.
            </p>
          </div>
        </section>

        {/* Primary path: Adaptive diagnostic */}
        <Card className="rounded-2xl border-[var(--primary-border)] bg-[var(--primary-soft)]/55">
          <CardPanel className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-soft-foreground)]">
                  <Compass className="h-3.5 w-3.5" />
                  Рекомендуем, если не уверен
                </div>
                <h2 className="mt-1 text-base font-bold text-foreground">
                  Пройти тест на распределение сил
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  От 4 до 12 вопросов (A2 → B2). Если блок окажется сложным, тест остановится раньше
                  и сразу покажет разбор ошибок и готовый план.
                </p>
              </div>
            </div>
            <Button
              size="lg"
              onClick={handleStartDiagnostic}
              className="pressable min-h-12 w-full rounded-xl text-sm font-semibold"
            >
              <Sparkles className="h-4 w-4" />
              Начать диагностику (1–3 мин)
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardPanel>
        </Card>

        {/* Alternative path: Self-assessment */}
        <section className="space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Или выбери уровень самостоятельно
          </div>
          <div className="space-y-2">
            {SELF_ASSESSMENT_PRESETS.map((preset) => {
              const selected = selectedPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedPreset(preset.id)}
                  aria-pressed={selected}
                  className={cn(
                    'pressable flex w-full items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    selected
                      ? 'border-primary bg-[var(--primary-soft)]/60'
                      : 'border-border bg-card hover:bg-muted/45'
                  )}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={selected ? 'default' : 'outline'}
                        className="text-[11px] font-bold"
                      >
                        {preset.badge}
                      </Badge>
                      <span className="text-sm font-bold text-foreground">{preset.titleRu}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-foreground/85">{preset.canDoRu}</p>
                    <p className="text-[11px] text-muted-foreground">{preset.descriptionRu}</p>
                  </div>
                  <div
                    className={cn(
                      'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card'
                    )}
                  >
                    {selected && <Check className="h-3.5 w-3.5" />}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Rhythm picker */}
        <section className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Комфортный ритм в день
          </div>
          <div className="grid grid-cols-3 gap-2">
            {RHYTHM_OPTIONS.map((key) => {
              const preset = SESSION_LENGTH_PRESETS[key];
              const active = selectedRhythm === key;
              return (
                <Button
                  key={key}
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedRhythm(key)}
                  className={cn(
                    'pressable flex h-auto min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2',
                    active
                      ? 'border-primary bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]'
                      : 'bg-card text-muted-foreground'
                  )}
                >
                  <span className="text-xs font-bold">~{preset.minutes} мин</span>
                  <span className="text-[11px] opacity-80">{preset.labelRu.replace(/\s*\(.*\)$/, '')}</span>
                </Button>
              );
            })}
          </div>
        </section>

        {/* Actions for self-assessment */}
        <div className="mt-1 space-y-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              size="lg"
              disabled={isSwitchingPacks}
              onClick={() => void handleApplySelfAssessment('start_session')}
              className="pressable min-h-12 w-full rounded-xl text-sm font-semibold"
            >
              {isSwitchingPacks ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              Начать ({activePreset.badge.split(' ')[0]})
            </Button>
            <Button
              variant="secondary"
              size="lg"
              disabled={isSwitchingPacks}
              onClick={() => void handleApplySelfAssessment('open_weak_theory')}
              className="pressable h-auto min-h-12 w-full whitespace-normal rounded-xl bg-[var(--info-soft)] py-2.5 text-center text-sm font-semibold text-info-foreground hover:bg-[var(--info-soft)]/80"
            >
              <BookOpen className="h-4 w-4" />
              Сначала почитать теорию
            </Button>
          </div>
          <Button
            variant="ghost"
            size="sm"
            disabled={isSwitchingPacks}
            onClick={() => void handleApplySelfAssessment('today')}
            className="pressable h-auto min-h-10 w-full whitespace-normal rounded-xl py-2 text-center text-xs font-medium text-muted-foreground"
          >
            Применить план и открыть экран «Сегодня»
          </Button>
        </div>
      </div>
    );
  }

  // ==================== STEP 2: ADAPTIVE DIAGNOSTIC TEST ====================
  if (step === 'diagnostic' && nextStep.nextQuestion) {
    const q = nextStep.nextQuestion;
    const questionNumber = nextStep.answeredCount + 1;
    const progressPct = Math.round((nextStep.answeredCount / nextStep.estimatedTotal) * 100);

    return (
      <div className="animate-item-in flex flex-1 flex-col gap-5 pb-6">
        <header className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleStepBackQuestion}
              className="pressable -ml-2 min-h-11 rounded-xl px-2.5 text-xs font-medium text-muted-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              Назад
            </Button>
            <div className="flex items-center gap-2">
              <Badge className="bg-[var(--primary-soft)] font-bold text-[var(--primary-soft-foreground)]">
                Блок {q.tier}
              </Badge>
              <span className="tabular-nums text-xs font-medium text-muted-foreground">
                Вопрос {questionNumber} из {nextStep.estimatedTotal}
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Закрыть диагностику"
              onClick={handleExit}
              className="pressable min-h-11 min-w-11 rounded-xl text-muted-foreground"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <Progress value={progressPct}>
            <ProgressTrack className="h-2 bg-muted">
              <ProgressIndicator className="rounded-full bg-primary transition-all duration-300" />
            </ProgressTrack>
          </Progress>
        </header>

        <Card key={q.id} className="animate-item-in rounded-2xl">
          <CardPanel className="space-y-4 p-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {q.topicLabelRu}
            </div>
            <p className="text-xl font-bold leading-snug text-foreground">
              {q.sentenceBefore}
              <span className="mx-1 inline-block min-w-16 rounded-lg border-b-2 border-primary bg-[var(--primary-soft)] px-2.5 py-0.5 text-center font-mono text-base text-[var(--primary-soft-foreground)]">
                ___
              </span>
              {q.sentenceAfter}
            </p>
            <p className="text-xs text-muted-foreground">
              Выбери правильную форму. Если сомневаешься — лучше нажми «Не знаю», чтобы план
              получился точнее.
            </p>
          </CardPanel>
        </Card>

        <div className="space-y-2.5">
          {q.options.map((opt, idx) => (
            <Button
              key={opt.id}
              type="button"
              variant="outline"
              onClick={() => handleAnswer(opt.id)}
              className="pressable flex min-h-13 w-full items-center justify-between rounded-2xl bg-card px-4 py-3 text-left text-[15px] font-semibold text-foreground hover:border-primary hover:bg-[var(--primary-soft)]/45"
            >
              <span>{opt.text}</span>
              <kbd className="hidden rounded-md border border-border bg-muted px-2 py-0.5 font-sans text-[11px] font-semibold text-muted-foreground sm:inline-flex">
                {idx + 1}
              </kbd>
            </Button>
          ))}

          <Button
            type="button"
            variant="ghost"
            onClick={() => handleAnswer(null)}
            className="pressable mt-1 flex h-auto min-h-12 w-full items-center justify-between whitespace-normal rounded-2xl border border-dashed border-border px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground hover:bg-muted/55 hover:text-foreground"
          >
            <span className="flex min-w-0 items-center gap-2">
              <HelpCircle className="h-4 w-4 shrink-0" />
              Не знаю — отметить как зону роста
            </span>
            <kbd className="hidden rounded-md border border-border bg-muted px-2 py-0.5 font-sans text-[10px] font-semibold sm:inline-flex">
              0
            </kbd>
          </Button>
        </div>
      </div>
    );
  }

  // ==================== STEP 3: DIAGNOSTIC RESULTS & PLAN ====================
  if (!evaluation) return null;

  const sortedRegistry = [...packRegistry].sort((a, b) => {
    const aRec = evaluation.recommendedPackIds.includes(a.packId) ? 0 : 1;
    const bRec = evaluation.recommendedPackIds.includes(b.packId) ? 0 : 1;
    return aRec - bRec;
  });
  const visiblePacks = showAllPacks ? sortedRegistry : sortedRegistry.slice(0, 5);

  return (
    <div className="animate-item-in flex flex-1 flex-col gap-4 pb-6">
      <div className="flex items-center justify-between gap-2">
        <Badge className="bg-[var(--success-soft)] font-bold text-success-foreground">
          Диагностика завершена
        </Badge>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleStartDiagnostic}
          className="pressable min-h-11 rounded-xl px-2.5 text-xs font-medium text-muted-foreground"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Заново
        </Button>
      </div>

      {/* Hero summary */}
      <Card className="rounded-2xl border-[var(--primary-border)] bg-[var(--primary-soft)]/45">
        <CardPanel className="flex items-center gap-4 p-4">
          <Mascot
            mood={evaluation.totalCorrect >= Math.ceil(evaluation.totalAnswered / 2) ? 'celebrate' : 'happy'}
            size="md"
            alt="Результат диагностики"
            className="shrink-0"
          />
          <div className="min-w-0 space-y-1">
            <div className="text-xs font-semibold text-muted-foreground">
              Твоя стартовая точка
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Уровень {evaluation.recommendedLevel}
              </h1>
              <Badge variant="outline" className="tabular-nums bg-card font-semibold">
                {evaluation.totalCorrect} из {evaluation.totalAnswered} верно
              </Badge>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {evaluation.mistakes.length === 0
                ? 'Отличный результат! Можно смело шлифовать сложную грамматику B2.'
                : `Нашли ${evaluation.mistakes.length} ${evaluation.mistakes.length === 1 ? 'тему' : evaluation.mistakes.length < 5 ? 'темы' : 'тем'} для точечного усиления и подобрали стартовые паки.`}
            </p>
          </div>
        </CardPanel>
      </Card>

      {evaluation.earlyStopReasonRu && (
        <Alert variant="info" className="rounded-2xl">
          <Compass className="h-4 w-4" />
          <AlertDescription className="text-xs leading-relaxed">
            {evaluation.earlyStopReasonRu}
          </AlertDescription>
        </Alert>
      )}

      {/* Tier strength breakdown */}
      <Card className="rounded-2xl">
        <CardPanel className="space-y-3 p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Карта сил по уровням
          </div>
          <div className="space-y-3">
            {evaluation.tierBreakdown.map((item) => {
              const pct = item.skipped ? 0 : Math.round((item.correct / item.total) * 100);
              return (
                <div key={item.tier} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-foreground">
                      {TIER_TITLES_RU[item.tier]}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {item.skipped
                        ? 'Пропущено автоматически'
                        : `${item.correct} / ${item.total} · ${item.status === 'strong' ? 'уверенно' : 'зона роста'}`}
                    </span>
                  </div>
                  <Progress value={pct}>
                    <ProgressTrack className="h-2 bg-muted">
                      <ProgressIndicator
                        className={cn(
                          'rounded-full',
                          item.skipped
                            ? 'bg-muted-foreground/30'
                            : item.status === 'strong'
                              ? 'bg-[var(--success)]'
                              : 'bg-primary'
                        )}
                      />
                    </ProgressTrack>
                  </Progress>
                </div>
              );
            })}
          </div>
        </CardPanel>
      </Card>

      {/* Detailed mistakes & "I don't know" breakdown */}
      {evaluation.mistakes.length > 0 && (
        <Card className="overflow-hidden rounded-2xl">
          <Collapsible open={mistakesOpen} onOpenChange={setMistakesOpen}>
            <CollapsibleTrigger
              render={
                <button
                  type="button"
                  className="pressable flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-semibold text-foreground outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                />
              }
            >
              <span>Где были промахи и почему ({evaluation.mistakes.length})</span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                  mistakesOpen && 'rotate-180'
                )}
              />
            </CollapsibleTrigger>
            <CollapsiblePanel>
              <div className="divide-y divide-border border-t border-border px-4">
                {evaluation.mistakes.map((m) => (
                  <div key={m.questionId} className="space-y-1.5 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px] font-bold">
                        {m.tier}
                      </Badge>
                      <span className="text-xs font-semibold text-foreground">
                        {m.topicLabelRu}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Твой ответ:{' '}
                      {m.userAnswerText ? (
                        <span className="font-medium text-destructive-foreground line-through">
                          {m.userAnswerText}
                        </span>
                      ) : (
                        <span className="font-medium text-warning-foreground">Не знаю</span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-success-foreground">
                      {m.resolvedSentence}
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {m.explanationRu}
                    </p>
                  </div>
                ))}
              </div>
            </CollapsiblePanel>
          </Collapsible>
        </Card>
      )}

      {/* Recommended packs with live switches */}
      <Card className="rounded-2xl">
        <CardPanel className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Подобранные паки ({customPackIds.length})
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Можешь сразу подправить набор — или изменить позже в «Карте паков».
              </p>
            </div>
          </div>

          <div className="divide-y divide-border">
            {visiblePacks.map((entry) => {
              const checked = customPackIds.includes(entry.packId);
              const isRec = evaluation.recommendedPackIds.includes(entry.packId);
              return (
                <div
                  key={entry.packId}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px] font-bold">
                        {entry.level}
                      </Badge>
                      <span className="text-xs font-semibold text-foreground">{entry.title}</span>
                      {isRec && (
                        <Badge className="bg-[var(--primary-soft)] text-[10px] font-semibold text-[var(--primary-soft-foreground)]">
                          Рекомендуем
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                      {entry.description}
                    </p>
                  </div>
                  <Switch
                    checked={checked}
                    disabled={checked && customPackIds.length <= 1}
                    onCheckedChange={() => handleToggleCustomPack(entry.packId)}
                    aria-label={`Включить пак ${entry.title}`}
                  />
                </div>
              );
            })}
          </div>

          {sortedRegistry.length > 5 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowAllPacks((v) => !v)}
              className="pressable h-auto min-h-10 w-full whitespace-normal rounded-xl py-2 text-center text-xs font-medium text-muted-foreground"
            >
              {showAllPacks
                ? 'Свернуть список паков'
                : `Показать все ${sortedRegistry.length} паков`}
            </Button>
          )}
        </CardPanel>
      </Card>

      {/* Rhythm selector */}
      <div className="grid grid-cols-3 gap-2">
        {RHYTHM_OPTIONS.map((key) => {
          const preset = SESSION_LENGTH_PRESETS[key];
          const active = selectedRhythm === key;
          return (
            <Button
              key={key}
              type="button"
              variant="outline"
              onClick={() => setSelectedRhythm(key)}
              className={cn(
                'pressable flex h-auto min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5',
                active
                  ? 'border-primary bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]'
                  : 'bg-card text-muted-foreground'
              )}
            >
              <span className="text-xs font-bold">~{preset.minutes} мин</span>
              <span className="text-[10px] opacity-80">{preset.labelRu.replace(/\s*\(.*\)$/, '')}</span>
            </Button>
          );
        })}
      </div>

      {/* Agreed 2 primary CTAs + subtle Home link */}
      <div className="space-y-2 pt-1">
        <Button
          size="xl"
          disabled={isSwitchingPacks}
          onClick={() => void handleApplyDiagnosticResult('start_session')}
          className="pressable min-h-13 w-full rounded-2xl text-[15px] font-semibold"
        >
          {isSwitchingPacks ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Play className="h-4 w-4 fill-current" />
          )}
          Начать первую тренировку
        </Button>

        <Button
          variant="secondary"
          size="lg"
          disabled={isSwitchingPacks}
          onClick={() => void handleApplyDiagnosticResult('open_weak_theory')}
          className="pressable h-auto min-h-12 w-full whitespace-normal rounded-2xl bg-[var(--info-soft)] py-2.5 text-center text-sm font-semibold text-info-foreground hover:bg-[var(--info-soft)]/80"
        >
          <BookOpen className="h-4 w-4" />
          Теория по слабой теме
        </Button>

        <Button
          variant="ghost"
          size="sm"
          disabled={isSwitchingPacks}
          onClick={() => void handleApplyDiagnosticResult('today')}
          className="pressable h-auto min-h-10 w-full whitespace-normal rounded-xl py-2 text-center text-xs font-medium text-muted-foreground"
        >
          Применить план и перейти на экран «Сегодня»
        </Button>
      </div>
    </div>
  );
}
