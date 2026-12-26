export interface QuizQuestion {
  id: string;
  topic: string;
  cefr: 'A2' | 'B1' | 'B2';
  promptEn: string;
  options: [string, string, string];
  correctIndex: 0 | 1 | 2;
  explanationRu: string;
}

export interface QuizCheckResult {
  question: QuizQuestion;
  selectedIndex: number;
  isCorrect: boolean;
  correctOption: string;
  selectedOption: string | null;
}

export const QUIZ_BANK: readonly QuizQuestion[] = [
  {
    id: 'q01',
    topic: 'Past Simple vs Present Perfect',
    cefr: 'A2',
    promptEn: 'I ___ my keys yesterday, so I could not open the door.',
    options: ['lost', 'have lost', 'had lose'],
    correctIndex: 0,
    explanationRu:
      'Есть закрытый маркер прошлого «yesterday» — время завершено, поэтому нужен Past Simple (lost).',
  },
  {
    id: 'q02',
    topic: 'Past Simple vs Present Perfect',
    cefr: 'A2',
    promptEn: 'She ___ three emails so far this morning.',
    options: ['wrote', 'has written', 'writes'],
    correctIndex: 1,
    explanationRu:
      'Маркер «so far this morning» означает незавершённый период с результатом к настоящему моменту — Present Perfect (has written).',
  },
  {
    id: 'q03',
    topic: 'Past Simple vs Present Perfect',
    cefr: 'B1',
    promptEn: 'We ___ in Berlin since 2021.',
    options: ['lived', 'are living', 'have lived'],
    correctIndex: 2,
    explanationRu:
      'Действие началось в прошлом («since 2021») и продолжается сейчас — используется Present Perfect (have lived), а не Past Simple.',
  },
  {
    id: 'q04',
    topic: 'will vs going to',
    cefr: 'A2',
    promptEn: 'Look at those dark clouds! It ___ rain soon.',
    options: ['is going to', 'will', 'shall'],
    correctIndex: 0,
    explanationRu:
      'Для прогноза по очевидным признакам прямо сейчас (тёмные тучи) используется «be going to».',
  },
  {
    id: 'q05',
    topic: 'will vs going to',
    cefr: 'A2',
    promptEn: 'The phone is ringing! — Okay, I ___ answer it.',
    options: ['am going to', 'will', 'am answering'],
    correctIndex: 1,
    explanationRu:
      'Спонтанное решение, принятое прямо в момент речи, выражается через «will».',
  },
  {
    id: 'q06',
    topic: 'will vs going to',
    cefr: 'B1',
    promptEn: 'We bought the tickets last week. We ___ fly to Rome on Friday.',
    options: ['will', 'are going to', 'have gone to'],
    correctIndex: 1,
    explanationRu:
      'План и намерение были приняты заранее (билеты уже куплены) — нужен оборот «be going to».',
  },
  {
    id: 'q07',
    topic: 'Conditionals',
    cefr: 'B1',
    promptEn: 'If it ___ tomorrow, we will stay at home.',
    options: ['rains', 'will rain', 'rained'],
    correctIndex: 0,
    explanationRu:
      'В First Conditional после «if» ставится Present Simple (rains), даже когда речь идёт о будущем.',
  },
  {
    id: 'q08',
    topic: 'Conditionals',
    cefr: 'B1',
    promptEn: 'If I ___ more free time, I would learn Japanese.',
    options: ['have', 'had', 'would have'],
    correctIndex: 1,
    explanationRu:
      'Воображаемая ситуация в настоящем (Second Conditional): «If + Past Simple (had), ... would + V1».',
  },
  {
    id: 'q09',
    topic: 'Conditionals',
    cefr: 'B2',
    promptEn: 'If they had left earlier, they ___ missed the train.',
    options: ["wouldn't", "wouldn't have", "hadn't"],
    correctIndex: 1,
    explanationRu:
      'Нереальное условие в прошлом (Third Conditional): «If + had V3, ... would have V3».',
  },
  {
    id: 'q10',
    topic: 'Passive Voice',
    cefr: 'B1',
    promptEn: 'This bridge ___ built in 1895.',
    options: ['was', 'has', 'is'],
    correctIndex: 0,
    explanationRu:
      'Мост не строил сам себя, а дата в прошлом (1895) — нужен Past Simple Passive: «was built».',
  },
  {
    id: 'q11',
    topic: 'Passive Voice',
    cefr: 'B2',
    promptEn: 'Your order ___ right now, please wait a minute.',
    options: ['is preparing', 'is being prepared', 'was prepared'],
    correctIndex: 1,
    explanationRu:
      'Действие происходит над заказом прямо сейчас («right now») — Present Continuous Passive: «is being prepared».',
  },
  {
    id: 'q12',
    topic: "mustn't vs don't have to",
    cefr: 'B1',
    promptEn: 'You ___ pay for water here — it is free.',
    options: ["mustn't", "don't have to", "can't"],
    correctIndex: 1,
    explanationRu:
      '«don’t have to» означает «нет необходимости / не обязан» (вода бесплатна), а «mustn’t» — строгий запрет.',
  },
  {
    id: 'q13',
    topic: "mustn't vs don't have to",
    cefr: 'B1',
    promptEn: 'Passengers ___ open the train doors while it is moving.',
    options: ["don't have to", "mustn't", "needn't"],
    correctIndex: 1,
    explanationRu:
      'Речь о строгом запрете из соображений безопасности — используется «mustn’t».',
  },
  {
    id: 'q14',
    topic: 'Неправильные глаголы',
    cefr: 'A2',
    promptEn: 'Have you ever ___ across a wide river? (swim)',
    options: ['swam', 'swum', 'swimmed'],
    correctIndex: 1,
    explanationRu:
      'После «have» в Present Perfect нужна третья форма (V3): swim – swam – swum.',
  },
  {
    id: 'q15',
    topic: 'Неправильные глаголы',
    cefr: 'B1',
    promptEn: 'She ___ the best seat by the window before anyone arrived. (choose)',
    options: ['chose', 'chosen', 'choosed'],
    correctIndex: 0,
    explanationRu:
      'В Past Simple без вспомогательного глагола нужна вторая форма (V2): choose – chose – chosen.',
  },
];

export function getQuizQuestionById(id: string): QuizQuestion | undefined {
  return QUIZ_BANK.find((q) => q.id === id);
}

export function pickRandomQuizQuestion(
  excludeId?: string,
  randomFn: () => number = Math.random
): QuizQuestion {
  const pool = excludeId ? QUIZ_BANK.filter((q) => q.id !== excludeId) : QUIZ_BANK;
  const source = pool.length > 0 ? pool : QUIZ_BANK;
  const idx = Math.min(source.length - 1, Math.max(0, Math.floor(randomFn() * source.length)));
  return source[idx] ?? QUIZ_BANK[0]!;
}

export function checkQuizAnswer(questionId: string, optionIndex: number): QuizCheckResult | null {
  const question = getQuizQuestionById(questionId);
  if (!question) {
    return null;
  }
  const selectedOption =
    Number.isInteger(optionIndex) && optionIndex >= 0 && optionIndex < question.options.length
      ? (question.options[optionIndex] ?? null)
      : null;
  return {
    question,
    selectedIndex: optionIndex,
    isCorrect: optionIndex === question.correctIndex,
    correctOption: question.options[question.correctIndex],
    selectedOption,
  };
}
