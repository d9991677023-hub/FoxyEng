export type PlacementTier = 'A2' | 'B1' | 'B2';

export interface PlacementOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface PlacementQuestion {
  id: string;
  tier: PlacementTier;
  packId: string;
  grammarNodeId: string;
  topicLabelRu: string;
  sentenceBefore: string;
  sentenceAfter: string;
  options: readonly PlacementOption[];
  explanationRu: string;
}

export const PLACEMENT_TIERS_ORDER: readonly PlacementTier[] = ['A2', 'B1', 'B2'];

/**
 * 12 автономных диагностических вопросов (по 4 на A2, B1 и B2).
 * Каждый вопрос привязан к реальному packId и grammarNodeId и не требует
 * предзагрузки всех 10 JSON-паков на первом экране.
 */
export const PLACEMENT_QUESTIONS: readonly PlacementQuestion[] = [
  // ========================= A2 (база) =========================
  {
    id: 'pl-a2-1',
    tier: 'A2',
    packId: 'core-tenses-a2',
    grammarNodeId: 'past-simple-vs-present-perfect',
    topicLabelRu: 'Past Simple vs Present Perfect',
    sentenceBefore: 'We ',
    sentenceAfter: ' to Lisbon last October.',
    options: [
      { id: 'a', text: 'flew', isCorrect: true },
      { id: 'b', text: 'have flown', isCorrect: false },
      { id: 'c', text: 'are flying', isCorrect: false },
    ],
    explanationRu:
      'Есть закрытая дата в прошлом (last October), поэтому нужен Past Simple (flew), а не Present Perfect.',
  },
  {
    id: 'pl-a2-2',
    tier: 'A2',
    packId: 'core-tenses-a2',
    grammarNodeId: 'present-simple-vs-present-continuous',
    topicLabelRu: 'Present Simple vs Continuous (глаголы состояния)',
    sentenceBefore: 'Can we talk later? I ',
    sentenceAfter: ' some quiet time right now.',
    options: [
      { id: 'a', text: 'am needing', isCorrect: false },
      { id: 'b', text: 'need', isCorrect: true },
      { id: 'c', text: 'needed', isCorrect: false },
    ],
    explanationRu:
      'Глагол need относится к глаголам состояния (stative verbs) и не ставится в Continuous даже со словами right now.',
  },
  {
    id: 'pl-a2-3',
    tier: 'A2',
    packId: 'future-forms-a2-b1',
    grammarNodeId: 'gram_future_will_vs_going_to',
    topicLabelRu: 'Future Forms (will vs be going to)',
    sentenceBefore: 'Look at those dark clouds! It ',
    sentenceAfter: ' rain soon.',
    options: [
      { id: 'a', text: 'is going to', isCorrect: true },
      { id: 'b', text: 'will', isCorrect: false },
      { id: 'c', text: 'rains', isCorrect: false },
    ],
    explanationRu:
      'Прогноз по очевидным признакам прямо перед глазами (чёрные тучи) строится через be going to.',
  },
  {
    id: 'pl-a2-4',
    tier: 'A2',
    packId: 'irregular-verbs-core',
    grammarNodeId: 'gram_irregular_verb_patterns',
    topicLabelRu: 'Неправильные глаголы (V2 vs V3)',
    sentenceBefore: 'Have you ever ',
    sentenceAfter: ' a presentation in English?',
    options: [
      { id: 'a', text: 'gave', isCorrect: false },
      { id: 'b', text: 'given', isCorrect: true },
      { id: 'c', text: 'gived', isCorrect: false },
    ],
    explanationRu:
      'После Have you ever нужна третья форма (V3) глагола give — given (give – gave – given).',
  },

  // ========================= B1 (средний) =========================
  {
    id: 'pl-b1-1',
    tier: 'B1',
    packId: 'past-narrative-a2-b1',
    grammarNodeId: 'gram_used_to_past_habits',
    topicLabelRu: 'Прошлые привычки (used to / didn’t use to)',
    sentenceBefore: 'Before remote work, I ',
    sentenceAfter: ' enjoy my daily commute.',
    options: [
      { id: 'a', text: "didn't used to", isCorrect: false },
      { id: 'b', text: "didn't use to", isCorrect: true },
      { id: 'c', text: "don't use to", isCorrect: false },
    ],
    explanationRu:
      'В отрицании после didn’t буква -d пропадает — правильно писать didn’t use to.',
  },
  {
    id: 'pl-b1-2',
    tier: 'B1',
    packId: 'b1-conditionals-passive',
    grammarNodeId: 'gram_b1_first_vs_second_conditional',
    topicLabelRu: 'First vs Second Conditional',
    sentenceBefore: 'If I ',
    sentenceAfter: ' you, I would accept that remote offer.',
    options: [
      { id: 'a', text: 'were', isCorrect: true },
      { id: 'b', text: 'am', isCorrect: false },
      { id: 'c', text: 'would be', isCorrect: false },
    ],
    explanationRu:
      'В совете Second Conditional используется формула If I were you, I would... (без would внутри if-части).',
  },
  {
    id: 'pl-b1-3',
    tier: 'B1',
    packId: 'b1-modals-articles',
    grammarNodeId: 'gram_b1_modals_obligation_deduction',
    topicLabelRu: 'Модальные глаголы (mustn’t vs don’t have to)',
    sentenceBefore: 'The museum is free on Sundays, so you ',
    sentenceAfter: ' buy a ticket.',
    options: [
      { id: 'a', text: "mustn't", isCorrect: false },
      { id: 'b', text: "don't have to", isCorrect: true },
      { id: 'c', text: "can't", isCorrect: false },
    ],
    explanationRu:
      '«Необязательно» передаётся через don’t have to, тогда как mustn’t означает строгий запрет.',
  },
  {
    id: 'pl-b1-4',
    tier: 'B1',
    packId: 'b1-gerund-infinitive-prepositions',
    grammarNodeId: 'gram_b1_gerund_vs_infinitive',
    topicLabelRu: 'Герундий vs инфинитив (suggest + V-ing)',
    sentenceBefore: 'Our guide suggested ',
    sentenceAfter: ' the museum tickets online.',
    options: [
      { id: 'a', text: 'to book', isCorrect: false },
      { id: 'b', text: 'booking', isCorrect: true },
      { id: 'c', text: 'book', isCorrect: false },
    ],
    explanationRu:
      'После глагола suggest в английском всегда используется герундий (V-ing), никогда инфинитив с to.',
  },

  // ========================= B2 (продвинутый) =========================
  {
    id: 'pl-b2-1',
    tier: 'B2',
    packId: 'b1-b2-relative-linking',
    grammarNodeId: 'gram_b1_b2_relative_clauses',
    topicLabelRu: 'Relative Clauses (Non-defining)',
    sentenceBefore: 'My old laptop, ',
    sentenceAfter: ' I bought six years ago, still runs fast.',
    options: [
      { id: 'a', text: 'that', isCorrect: false },
      { id: 'b', text: 'which', isCorrect: true },
      { id: 'c', text: 'what', isCorrect: false },
    ],
    explanationRu:
      'В Non-defining-придаточном (после запятой) слово that строго запрещено — для предметов используется which.',
  },
  {
    id: 'pl-b2-2',
    tier: 'B2',
    packId: 'b1-b2-relative-linking',
    grammarNodeId: 'gram_b1_b2_contrast_purpose_linkers',
    topicLabelRu: 'Связки контраста (Although vs Despite)',
    sentenceBefore: '',
    sentenceAfter: ' the two-hour delay, everyone stayed calm.',
    options: [
      { id: 'a', text: 'Despite', isCorrect: true },
      { id: 'b', text: 'Although', isCorrect: false },
      { id: 'c', text: 'Despite of', isCorrect: false },
    ],
    explanationRu:
      'Перед именной группой без глагола (the two-hour delay) используется Despite — строго без предлога of.',
  },
  {
    id: 'pl-b2-3',
    tier: 'B2',
    packId: 'b2-perfect-reported',
    grammarNodeId: 'gram_b2_reported_speech_indirect',
    topicLabelRu: 'Косвенные вопросы (прямой порядок слов)',
    sentenceBefore: 'Could you tell me where ',
    sentenceAfter: '?',
    options: [
      { id: 'a', text: 'is the station', isCorrect: false },
      { id: 'b', text: 'the station is', isCorrect: true },
      { id: 'c', text: 'does the station be', isCorrect: false },
    ],
    explanationRu:
      'После Could you tell me... инверсия отменяется — нужен прямой порядок слов: where the station is.',
  },
  {
    id: 'pl-b2-4',
    tier: 'B2',
    packId: 'b2-hypotheticals-wishes',
    grammarNodeId: 'gram_b2_third_mixed_conditionals',
    topicLabelRu: 'Mixed Conditionals (прошлое → сейчас)',
    sentenceBefore: 'If I had slept more, I ',
    sentenceAfter: ' so tired right now.',
    options: [
      { id: 'a', text: "wouldn't have felt", isCorrect: false },
      { id: 'b', text: "wouldn't feel", isCorrect: true },
      { id: 'c', text: "won't feel", isCorrect: false },
    ],
    explanationRu:
      'Маркер right now показывает результат в настоящем (Mixed Conditional): If + had V3, wouldn’t + V1.',
  },
];

export function formatPlacementSentence(question: PlacementQuestion, fill = '___'): string {
  return `${question.sentenceBefore}${fill}${question.sentenceAfter}`.replace(/\s+/g, ' ').trim();
}
