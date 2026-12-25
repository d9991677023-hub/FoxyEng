import {
  formatPlacementSentence,
  PLACEMENT_QUESTIONS,
  PLACEMENT_TIERS_ORDER,
  type PlacementQuestion,
  type PlacementTier,
} from './questions';

export type { PlacementTier };

export type PlacementRecommendedLevel = 'A2' | 'A2-B1' | 'B1' | 'B1-B2' | 'B2';
export type SelfAssessmentLevelId = 'a2' | 'b1' | 'b2';

export interface PlacementAnswer {
  questionId: string;
  /** null означает честное «Не знаю / Не уверен» */
  selectedOptionId: string | null;
}

export interface PlacementTierBreakdown {
  tier: PlacementTier;
  correct: number;
  answered: number;
  total: number;
  skipped: boolean;
  status: 'strong' | 'gap' | 'skipped';
}

export interface PlacementMistakeDetail {
  questionId: string;
  tier: PlacementTier;
  packId: string;
  grammarNodeId: string;
  topicLabelRu: string;
  promptSentence: string;
  resolvedSentence: string;
  userAnswerText: string | null;
  correctAnswerText: string;
  explanationRu: string;
}

export interface PlacementSummary {
  completedAt: string;
  source: 'diagnostic' | 'self_assessment';
  recommendedLevel: PlacementRecommendedLevel;
  stoppedEarlyAt: PlacementTier | null;
  tierScores: Record<PlacementTier, { correct: number; total: number; skipped: boolean }>;
  recommendedPackIds: string[];
  weakGrammarNodeIds: string[];
  primaryWeakGrammarNodeId: string;
}

export interface PlacementEvaluation extends PlacementSummary {
  tierBreakdown: PlacementTierBreakdown[];
  mistakes: PlacementMistakeDetail[];
  totalAnswered: number;
  totalCorrect: number;
  earlyStopReasonRu: string | null;
}

export interface SelfAssessmentPreset {
  id: SelfAssessmentLevelId;
  badge: string;
  titleRu: string;
  descriptionRu: string;
  canDoRu: string;
  recommendedLevel: PlacementRecommendedLevel;
  packIds: readonly string[];
  primaryGrammarNodeId: string;
}

export const SELF_ASSESSMENT_PRESETS: readonly SelfAssessmentPreset[] = [
  {
    id: 'a2',
    badge: 'A2 · База',
    titleRu: 'Навожу порядок в основе',
    descriptionRu: 'Времена Past/Present, будущее (will / going to) и 80 неправильных глаголов.',
    canDoRu: 'Понимаю простые фразы, но путаюсь в did / have done и формах глаголов.',
    recommendedLevel: 'A2',
    packIds: ['core-tenses-a2', 'irregular-verbs-core', 'future-forms-a2-b1'],
    primaryGrammarNodeId: 'past-simple-vs-present-perfect',
  },
  {
    id: 'b1',
    badge: 'B1 · Средний',
    titleRu: 'Говорю в быту, хочу уверенный B1',
    descriptionRu: 'Past Continuous & used to, условия, пассив, модальные, артикли и герундий.',
    canDoRu: 'Свободно общаюсь на знакомые темы, но буксую в сложных конструкциях и предлогах.',
    recommendedLevel: 'B1',
    packIds: [
      'past-narrative-a2-b1',
      'b1-conditionals-passive',
      'b1-modals-articles',
      'b1-gerund-infinitive-prepositions',
    ],
    primaryGrammarNodeId: 'gram_b1_first_vs_second_conditional',
  },
  {
    id: 'b2',
    badge: 'B1–B2 · Продвинутый',
    titleRu: 'Шлифую сложную грамматику',
    descriptionRu: 'Relative Clauses, связки despite/although, Perfect Continuous, косвенная речь, I wish.',
    canDoRu: 'Читаю и работаю на английском, хочу избавиться от тонких ошибок и звучать естественно.',
    recommendedLevel: 'B2',
    packIds: ['b1-b2-relative-linking', 'b2-perfect-reported', 'b2-hypotheticals-wishes'],
    primaryGrammarNodeId: 'gram_b2_perfect_continuous_vs_simple',
  },
];

export const PLACEMENT_PASS_THRESHOLD = 2; // минимум 2 из 4 верных на блоке для перехода выше
export const MAX_RECOMMENDED_PACKS = 4;

export function getSelfAssessmentPreset(id: SelfAssessmentLevelId): SelfAssessmentPreset {
  return SELF_ASSESSMENT_PRESETS.find((p) => p.id === id) ?? SELF_ASSESSMENT_PRESETS[0]!;
}

export function buildSelfAssessmentSummary(
  id: SelfAssessmentLevelId,
  selectedPackIds?: readonly string[],
  now = new Date()
): PlacementSummary {
  const preset = getSelfAssessmentPreset(id);
  const packs =
    selectedPackIds && selectedPackIds.length > 0 ? [...selectedPackIds] : [...preset.packIds];

  return {
    completedAt: now.toISOString(),
    source: 'self_assessment',
    recommendedLevel: preset.recommendedLevel,
    stoppedEarlyAt: null,
    tierScores: {
      A2: { correct: 0, total: 4, skipped: true },
      B1: { correct: 0, total: 4, skipped: true },
      B2: { correct: 0, total: 4, skipped: true },
    },
    recommendedPackIds: packs,
    weakGrammarNodeIds: [preset.primaryGrammarNodeId],
    primaryWeakGrammarNodeId: preset.primaryGrammarNodeId,
  };
}

function getQuestionsByTier(tier: PlacementTier): PlacementQuestion[] {
  return PLACEMENT_QUESTIONS.filter((q) => q.tier === tier);
}

function isAnswerCorrect(question: PlacementQuestion, answer: PlacementAnswer | undefined): boolean {
  if (!answer || answer.selectedOptionId === null) return false;
  const opt = question.options.find((o) => o.id === answer.selectedOptionId);
  return Boolean(opt?.isCorrect);
}

export interface NextPlacementState {
  done: boolean;
  nextQuestion: PlacementQuestion | null;
  stoppedEarlyAt: PlacementTier | null;
  currentTier: PlacementTier | null;
  answeredCount: number;
  estimatedTotal: number;
}

/**
 * Адаптивный шаг диагностики с ранним прерыванием:
 * - Если на блоке A2 меньше 2 из 4 верных ответов -> стоп после A2 (не мучаем B1/B2).
 * - Если на блоке B1 меньше 2 из 4 верных ответов -> стоп после B1 (не мучаем B2).
 * - Иначе проходим все 3 блока (12 вопросов).
 */
export function getNextPlacementStep(answers: readonly PlacementAnswer[]): NextPlacementState {
  const byId = new Map(answers.map((a) => [a.questionId, a]));

  for (let tIdx = 0; tIdx < PLACEMENT_TIERS_ORDER.length; tIdx++) {
    const tier = PLACEMENT_TIERS_ORDER[tIdx]!;
    const tierQuestions = getQuestionsByTier(tier);
    const unanswered = tierQuestions.find((q) => !byId.has(q.id));

    if (unanswered) {
      return {
        done: false,
        nextQuestion: unanswered,
        stoppedEarlyAt: null,
        currentTier: tier,
        answeredCount: answers.length,
        estimatedTotal: PLACEMENT_QUESTIONS.length,
      };
    }

    // Блок полностью пройден — проверяем порог для перехода на следующий уровень
    const correctInTier = tierQuestions.filter((q) => isAnswerCorrect(q, byId.get(q.id))).length;
    const hasNextTier = tIdx < PLACEMENT_TIERS_ORDER.length - 1;
    if (hasNextTier && correctInTier < PLACEMENT_PASS_THRESHOLD) {
      return {
        done: true,
        nextQuestion: null,
        stoppedEarlyAt: tier,
        currentTier: tier,
        answeredCount: answers.length,
        estimatedTotal: answers.length,
      };
    }
  }

  return {
    done: true,
    nextQuestion: null,
    stoppedEarlyAt: null,
    currentTier: 'B2',
    answeredCount: answers.length,
    estimatedTotal: PLACEMENT_QUESTIONS.length,
  };
}

function pushUniqueCapped(target: string[], candidates: readonly string[], cap: number): void {
  for (const id of candidates) {
    if (target.length >= cap) break;
    if (!target.includes(id)) {
      target.push(id);
    }
  }
}

export function evaluatePlacement(
  answers: readonly PlacementAnswer[],
  now = new Date()
): PlacementEvaluation {
  const byId = new Map(answers.map((a) => [a.questionId, a]));
  const stepState = getNextPlacementStep(answers);
  const stoppedEarlyAt = stepState.stoppedEarlyAt;

  const tierBreakdown: PlacementTierBreakdown[] = [];
  const tierScores: PlacementSummary['tierScores'] = {
    A2: { correct: 0, total: 4, skipped: false },
    B1: { correct: 0, total: 4, skipped: false },
    B2: { correct: 0, total: 4, skipped: false },
  };
  const mistakes: PlacementMistakeDetail[] = [];

  let totalAnswered = 0;
  let totalCorrect = 0;

  for (const tier of PLACEMENT_TIERS_ORDER) {
    const questions = getQuestionsByTier(tier);
    const answeredInTier = questions.filter((q) => byId.has(q.id));
    const skipped = answeredInTier.length === 0;
    let correct = 0;

    if (!skipped) {
      for (const q of answeredInTier) {
        totalAnswered++;
        const ans = byId.get(q.id)!;
        const rightOpt = q.options.find((o) => o.isCorrect)!;
        const chosenOpt =
          ans.selectedOptionId !== null
            ? q.options.find((o) => o.id === ans.selectedOptionId)
            : undefined;

        if (chosenOpt?.isCorrect) {
          correct++;
          totalCorrect++;
        } else {
          mistakes.push({
            questionId: q.id,
            tier: q.tier,
            packId: q.packId,
            grammarNodeId: q.grammarNodeId,
            topicLabelRu: q.topicLabelRu,
            promptSentence: formatPlacementSentence(q, '___'),
            resolvedSentence: formatPlacementSentence(q, rightOpt.text),
            userAnswerText: chosenOpt?.text ?? null,
            correctAnswerText: rightOpt.text,
            explanationRu: q.explanationRu,
          });
        }
      }
    }

    const status: PlacementTierBreakdown['status'] = skipped
      ? 'skipped'
      : correct >= 3
        ? 'strong'
        : 'gap';

    tierBreakdown.push({
      tier,
      correct,
      answered: answeredInTier.length,
      total: questions.length,
      skipped,
      status,
    });
    tierScores[tier] = { correct, total: questions.length, skipped };
  }

  // Определяем рекомендуемый уровень
  const a2 = tierScores.A2.correct;
  const b1 = tierScores.B1.correct;
  const b2 = tierScores.B2.correct;

  let recommendedLevel: PlacementRecommendedLevel;
  let earlyStopReasonRu: string | null = null;

  if (stoppedEarlyAt === 'A2' || a2 < PLACEMENT_PASS_THRESHOLD) {
    recommendedLevel = 'A2';
    if (stoppedEarlyAt === 'A2') {
      earlyStopReasonRu =
        'Тест остановился после блока A2, чтобы не тратить время на сложные темы — начнём с прочной базы.';
    }
  } else if (stoppedEarlyAt === 'B1' || b1 < PLACEMENT_PASS_THRESHOLD) {
    recommendedLevel = a2 >= 3 ? 'A2-B1' : 'A2';
    if (stoppedEarlyAt === 'B1') {
      earlyStopReasonRu =
        'Блок B2 пропущен автоматически — сначала закроем пробелы на переходе A2 → B1.';
    }
  } else if (b2 < 2) {
    recommendedLevel = 'B1';
  } else if (b2 < 4 || b1 < 3) {
    recommendedLevel = 'B1-B2';
  } else {
    recommendedLevel = 'B2';
  }

  // Формируем сбалансированный набор стартовых паков (2..4 пака, приоритет у реальных пробелов)
  const recommendedPackIds: string[] = [];
  const missedPackIds = mistakes.map((m) => m.packId);

  const fallbackByLevel: Record<PlacementRecommendedLevel, readonly string[]> = {
    A2: ['core-tenses-a2', 'irregular-verbs-core', 'future-forms-a2-b1'],
    'A2-B1': [
      'future-forms-a2-b1',
      'past-narrative-a2-b1',
      'irregular-verbs-core',
      'b1-conditionals-passive',
    ],
    B1: [
      'b1-conditionals-passive',
      'b1-modals-articles',
      'b1-gerund-infinitive-prepositions',
      'past-narrative-a2-b1',
    ],
    'B1-B2': [
      'b1-b2-relative-linking',
      'b2-perfect-reported',
      'b1-gerund-infinitive-prepositions',
      'b2-hypotheticals-wishes',
    ],
    B2: ['b2-perfect-reported', 'b2-hypotheticals-wishes', 'b1-b2-relative-linking'],
  };

  pushUniqueCapped(recommendedPackIds, missedPackIds, MAX_RECOMMENDED_PACKS);
  pushUniqueCapped(
    recommendedPackIds,
    fallbackByLevel[recommendedLevel],
    Math.max(3, Math.min(MAX_RECOMMENDED_PACKS, recommendedPackIds.length + 2))
  );
  // Гарантируем верхний лимит
  const finalPackIds = recommendedPackIds.slice(0, MAX_RECOMMENDED_PACKS);

  const weakGrammarNodeIds = Array.from(new Set(mistakes.map((m) => m.grammarNodeId)));
  const fallbackNodeByLevel: Record<PlacementRecommendedLevel, string> = {
    A2: 'past-simple-vs-present-perfect',
    'A2-B1': 'gram_future_will_vs_going_to',
    B1: 'gram_b1_first_vs_second_conditional',
    'B1-B2': 'gram_b1_b2_relative_clauses',
    B2: 'gram_b2_third_mixed_conditionals',
  };
  const primaryWeakGrammarNodeId =
    weakGrammarNodeIds[0] ?? fallbackNodeByLevel[recommendedLevel];

  return {
    completedAt: now.toISOString(),
    source: 'diagnostic',
    recommendedLevel,
    stoppedEarlyAt,
    tierScores,
    recommendedPackIds: finalPackIds,
    weakGrammarNodeIds,
    primaryWeakGrammarNodeId,
    tierBreakdown,
    mistakes,
    totalAnswered,
    totalCorrect,
    earlyStopReasonRu,
  };
}

/**
 * Показываем первичный экран онбординга только новым пользователям,
 * которые ещё не завершили настройку и не имеют истории ревью.
 */
export function shouldPromptInitialOnboarding(params: {
  onboardingCompleted: boolean;
  totalReviewLogs: number;
}): boolean {
  return !params.onboardingCompleted && params.totalReviewLogs === 0;
}
