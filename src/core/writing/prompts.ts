export interface WritingPrompt {
  id: string;
  grammarNodeId: string;
  level: 'A2' | 'B1' | 'B2';
  titleRu: string;
  taskRu: string;
  minWords: number;
  targetMarkers: string[];
  rubricRu: [string, string, string];
}

export const WRITING_PROMPTS: readonly WritingPrompt[] = [
  {
    id: 'wp-ps-pp-week',
    grammarNodeId: 'past-simple-vs-present-perfect',
    level: 'A2',
    titleRu: 'Итоги недели: успехи и хвосты',
    taskRu:
      'Напиши 3–5 предложений о том, что ты уже успел сделать на этой неделе, что ещё не закончил, и что произошло вчера или на выходных.',
    minWords: 20,
    targetMarkers: ['already', 'yet', 'yesterday', 'have', 'has', 'last'],
    rubricRu: [
      'Есть хотя бы 1 предложение в Present Perfect с already / yet / just',
      'Есть хотя бы 1 предложение в Past Simple с конкретным временем (yesterday / last ...)',
      'Нет ошибки сочетания yesterday + have/has',
    ],
  },
  {
    id: 'wp-ps-pp-travel',
    grammarNodeId: 'past-simple-vs-present-perfect',
    level: 'A2',
    titleRu: 'Опыт путешествий и последняя поездка',
    taskRu:
      'Расскажи в 3–5 предложениях, где ты уже бывал (опыт без точной даты), и добавь одну деталь о конкретной поездке в прошлом.',
    minWords: 20,
    targetMarkers: ['ever', 'never', 'been', 'went', 'visited', 'ago'],
    rubricRu: [
      'Жизненный опыт описан через have/has been или never',
      'Конкретная поездка описана через Past Simple (went / saw / visited)',
      'Неправильные глаголы стоят в верной форме (V2 vs V3)',
    ],
  },
  {
    id: 'wp-prs-prc-day',
    grammarNodeId: 'present-simple-vs-present-continuous',
    level: 'A2',
    titleRu: 'Обычный день vs прямо сейчас',
    taskRu:
      'Сравни свой обычный будний день (2 предложения в Present Simple) с тем, чем ты занимаешься прямо сейчас или на этой неделе (2 предложения в Present Continuous).',
    minWords: 22,
    targetMarkers: ['usually', 'every day', 'now', 'at the moment', 'this week', 'am'],
    rubricRu: [
      'Привычки описаны без -ing и без лишней связки am/is/are',
      'Для действия сейчас использована связка am/is/are + V-ing',
      'Добавлено хотя бы одно слово-маркер времени',
    ],
  },
  {
    id: 'wp-future-weekend',
    grammarNodeId: 'gram_future_will_vs_going_to',
    level: 'A2',
    titleRu: 'Планы, прогнозы и обещания',
    taskRu:
      'Напиши 3–5 предложений: одно своё давнее намерение на месяц (going to), одно предсказание (I think... will / look at... going to) и одно обещание другу (I promise I will...).',
    minWords: 22,
    targetMarkers: ['going to', 'will', 'promise', 'probably', 'think'],
    rubricRu: [
      'Намерение передано через am/is/are going to + V1',
      'Обещание или мнение передано через will',
      'После will и going to глагол стоит в начальной форме V1',
    ],
  },
  {
    id: 'wp-future-arrangements',
    grammarNodeId: 'gram_future_arrangements_pc_vs_going_to',
    level: 'B1',
    titleRu: 'Ближайшие выходные: расписание и мечты',
    taskRu:
      'Опиши 2 твёрдые договорённости с точным временем на ближайшие дни (Present Continuous) и 2 личных плана без точной даты (going to).',
    minWords: 22,
    targetMarkers: ['tomorrow', 'on Saturday', 'at', 'going to', 'next week', 'tonight'],
    rubricRu: [
      'Точные встречи записаны в Present Continuous (+ время/день)',
      'Общие намерения переданы через be going to',
      'Не смешаны конструкции is going + -ing',
    ],
  },
  {
    id: 'wp-b1-cond-time',
    grammarNodeId: 'gram_b1_first_vs_second_conditional',
    level: 'B1',
    titleRu: 'Если бы я мог вернуться на 5 лет назад',
    taskRu:
      'Напиши 3–5 предложений: 1 реальное условие на завтра (First Conditional) и 2 гипотетических рассуждения о прошлом/совете (Second Conditional, например If I had... / If I were you...).',
    minWords: 25,
    targetMarkers: ['if', 'will', 'would', 'were', 'had'],
    rubricRu: [
      'Внутри if-части нет will или would',
      'В First Conditional использованы Present Simple + will',
      'В Second Conditional использованы Past Simple / were + would',
    ],
  },
  {
    id: 'wp-b1-cond-advice',
    grammarNodeId: 'gram_b1_first_vs_second_conditional',
    level: 'B1',
    titleRu: 'Совет другу о новой работе',
    taskRu:
      'Друг думает сменить работу. Напиши 3–4 предложения с реальным прогнозом (If you apply..., you will...) и советом через If I were you, I would...',
    minWords: 22,
    targetMarkers: ['if', 'were', 'would', 'will', 'unless'],
    rubricRu: [
      'Использована конструкция If I were you, I would...',
      'Нет will после слова if',
      'Логично разделены реальный сценарий и гипотетический совет',
    ],
  },
  {
    id: 'wp-b1-passive-object',
    grammarNodeId: 'gram_b1_passive_present_past',
    level: 'B1',
    titleRu: 'Как устроен мой любимый предмет',
    taskRu:
      'Выбери любой предмет (кофе, телефон, велосипед, приложение) и опиши его в 3–5 предложениях в Passive Voice: из чего его делают, где продают и кем/когда он был создан.',
    minWords: 22,
    targetMarkers: ['is made', 'are sold', 'was built', 'was designed', 'by'],
    rubricRu: [
      'Есть минимум 1 предложение в Present Simple Passive (is/are + V3)',
      'Есть минимум 1 предложение в Past Simple Passive (was/were + V3)',
      'Предлог by использован только перед реальным исполнителем',
    ],
  },
  {
    id: 'wp-b1-passive-city',
    grammarNodeId: 'gram_b1_passive_present_past',
    level: 'B1',
    titleRu: 'История любимого места в городе',
    taskRu:
      'Расскажи о здании, парке или кафе в 3–5 предложениях, используя безличные конструкции через Passive (когда построили, кто спроектировал, что там подают/делают сегодня).',
    minWords: 22,
    targetMarkers: ['was built', 'were', 'is', 'are', 'by'],
    rubricRu: [
      'Русские безличные фразы («построили») переведены через Passive',
      'Везде использована третья форма глагола (V3)',
      'Согласованы was/were и is/are с числом подлежащего',
    ],
  },
  {
    id: 'wp-b1-modals-rules',
    grammarNodeId: 'gram_b1_modals_obligation_deduction',
    level: 'B1',
    titleRu: 'Правила моего идеального офиса или дома',
    taskRu:
      'Опиши 3–5 предложений с правилами пространства: что строго запрещено (mustn’t), что необязательно (don’t have to) и одну догадку о коллеге или соседе (must be / can’t be).',
    minWords: 22,
    targetMarkers: ["mustn't", "don't have to", 'must be', "can't be", 'have to'],
    rubricRu: [
      'Строгий запрет выражен через mustn’t, а не don’t have to',
      'Отсутствие обязанности передано через don’t/doesn’t have to',
      'Для догадки использованы must be / can’t be / might be',
    ],
  },
  {
    id: 'wp-b1-articles-trip',
    grammarNodeId: 'gram_b1_articles_quantifiers',
    level: 'B1',
    titleRu: 'Советы для путешествия налегке',
    taskRu:
      'Напиши 3–5 предложений с советами для поездки: сколько багажа/времени/денег брать (much/many/a few/a little) и кем работает твой попутчик (с правильным артиклем).',
    minWords: 22,
    targetMarkers: ['much', 'many', 'a few', 'a little', 'advice', 'luggage'],
    rubricRu: [
      'Нет артикля a/an перед неисчисляемыми advice и luggage',
      'Верно выбраны few/a few (исчисляемые) и little/a little (неисчисляемые)',
      'Перед профессией в единственном числе стоит артикль a/an',
    ],
  },
  {
    id: 'wp-b2-perfect-project',
    grammarNodeId: 'gram_b2_perfect_continuous_vs_simple',
    level: 'B2',
    titleRu: 'Статус проекта: процесс и результаты',
    taskRu:
      'Опиши текущую задачу в 4–5 предложениях: как долго ты над ней работаешь (Present Perfect Continuous), сколько уже успел сделать (Present Perfect Simple) и что произошло до старта (Past Perfect).',
    minWords: 28,
    targetMarkers: ['have been', 'since', 'for', 'already', 'by the time', 'had'],
    rubricRu: [
      'Длительность процесса передана через have/has been + V-ing',
      'Измеримый результат или стативный глагол стоят в Perfect Simple',
      'Более раннее событие в прошлом оформлено через had + V3',
    ],
  },
  {
    id: 'wp-b2-reported-call',
    grammarNodeId: 'gram_b2_reported_speech_indirect',
    level: 'B2',
    titleRu: 'Краткий пересказ важного разговора',
    taskRu:
      'Перескажи разговор с другом или клиентом в 3–5 предложениях: используй told me / said that с backshift и заверши вежливым косвенным вопросом (Could you tell me... / Do you know...).',
    minWords: 26,
    targetMarkers: ['told me', 'said that', 'would', 'could you tell me', 'if'],
    rubricRu: [
      'Везде использовано told me (а не said me)',
      'Выдержан сдвиг времени назад после прошедшего глагола речи',
      'В косвенном вопросе прямой порядок слов (без do/does/did)',
    ],
  },
];

export function getWritingPromptById(id: string): WritingPrompt | undefined {
  return WRITING_PROMPTS.find((p) => p.id === id);
}
