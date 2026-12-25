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
  {
    id: 'wp-prs-prc-temporary',
    grammarNodeId: 'present-simple-vs-present-continuous',
    level: 'A2',
    titleRu: 'Необычная неделя: привычки против исключений',
    taskRu:
      'Опиши в 3–5 предложениях 2 свои стабильные привычки или предпочтения (Present Simple + глагол состояния вроде prefer/know/need) и 2 временных изменения на этой неделе (Present Continuous).',
    minWords: 22,
    targetMarkers: ['usually', 'prefer', 'need', 'this week', 'currently', 'working'],
    rubricRu: [
      'Глаголы состояния (prefer / need / know) употреблены без -ing',
      'Временные ситуации на этой неделе описаны в Present Continuous',
      'Нет путаницы между постоянной привычкой и временным периодом',
    ],
  },
  {
    id: 'wp-future-spontaneous',
    grammarNodeId: 'gram_future_will_vs_going_to',
    level: 'A2',
    titleRu: 'Экстренная помощь другу и прогноз по фактам',
    taskRu:
      'Представь, что друг опаздывает в аэропорт и надвигается гроза. Напиши 3–5 предложений: прогноз по видимым признакам (going to), мгновенное предложение помощи (will) и обещание.',
    minWords: 22,
    targetMarkers: ['going to', 'will', "I'll", 'promise', 'look at'],
    rubricRu: [
      'Прогноз по очевидным признакам выражен через be going to',
      'Спонтанное предложение помощи и обещание оформлены через will',
      'После will нет частицы to',
    ],
  },
  {
    id: 'wp-future-calendar',
    grammarNodeId: 'gram_future_arrangements_pc_vs_going_to',
    level: 'B1',
    titleRu: 'Рабочий календарь на неделю и личные цели',
    taskRu:
      'Напиши 4 предложения: 2 подтверждённые встречи с точным временем (Present Continuous) и 2 личных намерения на месяц без точной даты (be going to).',
    minWords: 24,
    targetMarkers: ['tomorrow', 'at', 'on Friday', 'going to', 'meeting', 'signing'],
    rubricRu: [
      'Подтверждённые встречи с временем записаны в Present Continuous',
      'Личные намерения без точной даты выражены через be going to',
      'Нет ошибки смешения конструкций вроде going to signing',
    ],
  },
  {
    id: 'wp-irv-crazy-day',
    grammarNodeId: 'gram_irregular_verb_patterns',
    level: 'A2',
    titleRu: 'День, когда всё пошло не по плану',
    taskRu:
      'Расскажи короткую историю в 4–5 предложениях о забавном или хаотичном дне, используя минимум 5 неправильных глаголов в Past Simple (например: woke up, forgot, lost, ran, bought, met).',
    minWords: 24,
    targetMarkers: ['woke', 'forgot', 'lost', 'took', 'bought', 'found'],
    rubricRu: [
      'Использовано минимум 5 неправильных глаголов в форме V2',
      'Нет выдуманных форм с -ed (вроде losed, buyed, spended)',
      'Глаголы согласованы с контекстом завершённого дня в прошлом',
    ],
  },
  {
    id: 'wp-irv-recent-updates',
    grammarNodeId: 'gram_irregular_verb_patterns',
    level: 'B1',
    titleRu: 'Новости месяца: что уже сделано (V3)',
    taskRu:
      'Напиши 4 предложения о недавних событиях и результатах (Present Perfect или Passive), используя минимум 4 третьих формы (V3): written, built, chosen, flown, taken, broken, spoken.',
    minWords: 24,
    targetMarkers: ['have', 'has', 'written', 'taken', 'chosen', 'spoken'],
    rubricRu: [
      'После have/has/was/were везде стоит именно третья форма (V3)',
      'Не перепутаны V2 и V3 (например: wrote vs written, flew vs flown)',
      'Минимум 4 разных неправильных глагола употреблены в контексте',
    ],
  },
  {
    id: 'wp-b1-modals-mystery',
    grammarNodeId: 'gram_b1_modals_obligation_deduction',
    level: 'B1',
    titleRu: 'Детектив по деталям: догадки о незнакомце',
    taskRu:
      'Представь человека в кафе с чемоданом, картой города и тремя чашками кофе. Напиши 4 предложения с догадками разной уверенности (must be, might be, can’t be) и одним правилом кафе.',
    minWords: 24,
    targetMarkers: ['must be', "can't be", 'might be', "mustn't", "don't have to"],
    rubricRu: [
      'Уверенная догадка выражена через must be, отрицательная — через can’t be',
      'Возможность выражена через might/may/could be',
      'После модальных глаголов нет частицы to',
    ],
  },
  {
    id: 'wp-b1-articles-new-flat',
    grammarNodeId: 'gram_b1_articles_quantifiers',
    level: 'B1',
    titleRu: 'Обзор новой квартиры или рабочего места',
    taskRu:
      'Опиши в 4 предложениях комнату или офис: сколько там мебели/света/вещей (little / a little / few / a few / much / many), используя неисчисляемые слова furniture, information или news.',
    minWords: 24,
    targetMarkers: ['furniture', 'little', 'a few', 'much', 'the', 'a'],
    rubricRu: [
      'Неисчисляемые furniture / information / news стоят в ед. числе без артикля a/an',
      'Квантификаторы little/much и few/many верно разделены по исчисляемости',
      'Определённый артикль the использован для конкретных объектов комнаты',
    ],
  },
  {
    id: 'wp-b2-perfect-chronology',
    grammarNodeId: 'gram_b2_perfect_continuous_vs_simple',
    level: 'B2',
    titleRu: 'Цепочка событий: до и во время поездки',
    taskRu:
      'Напиши 4–5 предложений о поездке или рабочем релизе: что произошло заранее (Past Perfect с by the time / before), что длится до сих пор (Present Perfect Continuous) и каков измеримый итог (Perfect Simple).',
    minWords: 28,
    targetMarkers: ['by the time', 'had', 'have been', 'for', 'since', 'already'],
    rubricRu: [
      'Событие «раньше другого в прошлом» передано через had + V3',
      'Длительный процесс до настоящего момента оформлен через have/has been + V-ing',
      'Подсчитанный результат (сколько раз/штук) стоит в Perfect Simple',
    ],
  },
  {
    id: 'wp-b2-reported-inquiry',
    grammarNodeId: 'gram_b2_reported_speech_indirect',
    level: 'B2',
    titleRu: 'Вежливое письмо в службу поддержки',
    taskRu:
      'Напиши короткое сообщение в поддержку (4 предложения): перескажи, что тебе пообещал оператор вчера (backshift: warned/promised/told me), и задай 2 вежливых косвенных вопроса (Could you tell me... / Do you know whether...).',
    minWords: 28,
    targetMarkers: ['told me', 'warned', 'would', 'could you tell me', 'whether', 'do you know'],
    rubricRu: [
      'В пересказе соблюдён сдвиг времён назад (will → would, past → past perfect)',
      'В обоих косвенных вопросах прямой порядок слов без do/does/did',
      'Для вопроса «да/нет» использовано if или whether',
    ],
  },
  // --- Wave 2: past-narrative-a2-b1 ---
  {
    id: 'wp-pn-interrupted-evening',
    grammarNodeId: 'gram_past_continuous_vs_simple',
    level: 'A2',
    titleRu: 'Неожиданное происшествие: фон и событие',
    taskRu:
      'Опиши в 4 предложениях небольшой случай из жизни (внезапный дождь, звонок, отключение света): чем ты занимался на фоне (Past Continuous с while) и что неожиданно произошло (Past Simple с when).',
    minWords: 24,
    targetMarkers: ['was', 'were', 'while', 'when', 'suddenly'],
    rubricRu: [
      'Длительный фон оформлен через was/were + V-ing',
      'Прерывающее событие стоит в Past Simple (V2)',
      'Союзы while и when использованы логично',
    ],
  },
  {
    id: 'wp-pn-exact-moment',
    grammarNodeId: 'gram_past_continuous_vs_simple',
    level: 'A2',
    titleRu: 'Кадр из вчерашнего дня',
    taskRu:
      'Напиши 3–5 предложений о том, чем ты и твои близкие были заняты в конкретное время вчера (например, в 8 утра и в 9 вечера), и добавь 1 короткое событие, которое случилось в этот момент.',
    minWords: 22,
    targetMarkers: ['yesterday', 'at', 'was', 'were', 'when'],
    rubricRu: [
      'Для точного часа в прошлом использован Past Continuous',
      'Согласованы was (I/he/she) и were (you/we/they)',
      'Короткое событие оформлено через Past Simple',
    ],
  },
  {
    id: 'wp-pn-childhood-habits',
    grammarNodeId: 'gram_used_to_past_habits',
    level: 'B1',
    titleRu: 'Как изменились мои привычки за 5 лет',
    taskRu:
      'Сравни в 4–5 предложениях: 2 вещи, которые ты раньше делал или любил (used to), 1 вещь, которой раньше не делал (didn’t use to), и как это происходит сейчас (usually + Present Simple).',
    minWords: 25,
    targetMarkers: ['used to', "didn't use to", 'now', 'usually', 'anymore'],
    rubricRu: [
      'В утверждении использовано used to + V1',
      'В отрицании написано didn’t use to (без буквы -d у use)',
      'Для привычек в настоящем использован Present Simple + usually',
    ],
  },
  {
    id: 'wp-pn-old-neighbourhood',
    grammarNodeId: 'gram_used_to_past_habits',
    level: 'B1',
    titleRu: 'Мой район раньше и сейчас',
    taskRu:
      'Опиши в 4 предложениях, как изменился твой город или район: что там было раньше (There used to be...), чего раньше не было (didn’t use to have) и что появилось недавно.',
    minWords: 24,
    targetMarkers: ['used to be', "didn't use to", 'nowadays', 'now', 'changed'],
    rubricRu: [
      'Прошлые состояния описаны через used to be / used to have',
      'Нет ошибки didn’t used to',
      'Показан чёткий контраст между прошлым и настоящим',
    ],
  },
  // --- Wave 2: b1-gerund-infinitive-prepositions ---
  {
    id: 'wp-gi-productivity-tips',
    grammarNodeId: 'gram_b1_gerund_vs_infinitive',
    level: 'B1',
    titleRu: 'Мои правила продуктивного дня',
    taskRu:
      'Напиши 4–5 предложений о своих рабочих привычках, используя минимум 2 глагола с герундием (enjoy / avoid / suggest / finish + V-ing) и 2 глагола с инфинитивом (decide / manage / promise + to V1).',
    minWords: 26,
    targetMarkers: ['avoid', 'enjoy', 'suggest', 'decide to', 'manage to'],
    rubricRu: [
      'После avoid / enjoy / suggest стоит V-ing (а не to V1)',
      'После decide / manage / promise стоит инфинитив с to',
      'После любых предлогов глагол стоит в форме V-ing',
    ],
  },
  {
    id: 'wp-gi-polite-email',
    grammarNodeId: 'gram_b1_gerund_vs_infinitive',
    level: 'B1',
    titleRu: 'Короткое письмо коллеге с предложением',
    taskRu:
      'Напиши короткое письмо (4 предложения): предложи перенести встречу (suggest + V-ing), вежливо попроси прислать файл (Would you mind + V-ing?), пообещай ответить вовремя и заверши через look forward to + V-ing.',
    minWords: 25,
    targetMarkers: ['suggest', 'would you mind', 'promise to', 'look forward to'],
    rubricRu: [
      'После suggest и Would you mind использован герундий (V-ing)',
      'В завершении написано look forward to + V-ing (например, hearing / seeing)',
      'После promise использован инфинитив с to',
    ],
  },
  {
    id: 'wp-gi-skills-and-schedule',
    grammarNodeId: 'gram_b1_prepositions_time_dependent',
    level: 'B1',
    titleRu: 'Мои сильные стороны и рабочий график',
    taskRu:
      'Напиши 4 предложения о себе: в чём ты хорош (good at), чем интересуешься (interested in), за что отвечаешь (responsible for) и от чего зависят твои планы (depend on) с точным предлогом времени (at/on/in).',
    minWords: 25,
    targetMarkers: ['good at', 'interested in', 'responsible for', 'depend on', 'on'],
    rubricRu: [
      'Зависимые предлоги выбраны без русских калек (depend on, good at, interested in)',
      'После предлогов перед глаголом стоит -ing',
      'Предлоги времени at / on / in соответствуют часу, дню или месяцу',
    ],
  },
  {
    id: 'wp-gi-trip-during-while',
    grammarNodeId: 'gram_b1_prepositions_time_dependent',
    level: 'B1',
    titleRu: 'Короткий дневник поездки (for / during / while)',
    taskRu:
      'Опиши дорогу или перелёт в 4 предложениях, обязательно использовав все три маркера: for (длительность в часах), during (перед существительным вроде the flight) и while (перед действием).',
    minWords: 24,
    targetMarkers: ['for', 'during', 'while', 'on', 'at'],
    rubricRu: [
      'После during стоит существительное (during the flight / trip)',
      'После while стоит действие с глаголом (while we were flying / while waiting)',
      'For использован перед отрезком времени с числом (for two hours)',
    ],
  },
  // --- Wave 2: b1-b2-relative-linking ---
  {
    id: 'wp-rl-favourite-place',
    grammarNodeId: 'gram_b1_b2_relative_clauses',
    level: 'B1',
    titleRu: 'Любимое место и люди вокруг него',
    taskRu:
      'Опиши любимое кафе, город или коворкинг в 4 предложениях, используя where (место), whose (чей владелец/дизайн) и одно Non-defining-придаточное в запятых (, which ... ,).',
    minWords: 28,
    targetMarkers: ['where', 'whose', 'which', 'who'],
    rubricRu: [
      'В Non-defining-придаточном после запятой использовано which/who (а не that)',
      'Whose стоит перед существительным и не перепутано с who’s',
      'В придаточном нет лишнего дублирующего местоимения (there / it / him)',
    ],
  },
  {
    id: 'wp-rl-mentor-tool',
    grammarNodeId: 'gram_b1_b2_relative_clauses',
    level: 'B2',
    titleRu: 'Инструмент или наставник, который мне помог',
    taskRu:
      'Расскажи в 4 предложениях о человеке или приложении, которые ускорили твою работу: добавь Defining clause (that/who), Non-defining clause в запятых и итоговую оценку всего факта через «, which ...».',
    minWords: 28,
    targetMarkers: ['who', 'that', 'which', 'whose'],
    rubricRu: [
      'Для оценки целого факта после запятой использовано , which (а не , what)',
      'Разделены Defining (без запятых) и Non-defining (в запятых)',
      'Относительные местоимения who/which/whose выбраны точно по смыслу',
    ],
  },
  {
    id: 'wp-rl-overcoming-obstacle',
    grammarNodeId: 'gram_b1_b2_contrast_purpose_linkers',
    level: 'B2',
    titleRu: 'Задача, которую удалось решить вопреки всему',
    taskRu:
      'Напиши 4–5 предложений о сложной задаче или поездке, используя обе контрастные структуры (Although + S + V и Despite + сущ./V-ing) и одну связку цели (in order to или so that).',
    minWords: 30,
    targetMarkers: ['although', 'despite', 'however', 'in order to', 'so that'],
    rubricRu: [
      'После despite нет предлога of и нет полноценного глагола-сказуемого',
      'В предложении с although нет лишнего союза but',
      'Связка цели (in order to + V1 или so that + S + modal) построена верно',
    ],
  },
  {
    id: 'wp-rl-remote-pros-cons',
    grammarNodeId: 'gram_b1_b2_contrast_purpose_linkers',
    level: 'B2',
    titleRu: 'Плюсы и минусы удалённой работы',
    taskRu:
      'Сформулируй взвешенное мнение в 4 предложениях, используя even though, in spite of, however и in order not to (отрицательная цель).',
    minWords: 30,
    targetMarkers: ['even though', 'in spite of', 'however', 'in order not to'],
    rubricRu: [
      'Even though вводит полное предложение (подлежащее + глагол)',
      'In spite of вводит существительное или герундий (V-ing)',
      'Отрицательная цель оформлена строго как in order not to + V1',
    ],
  },
  // --- Wave 2: b2-hypotheticals-wishes ---
  {
    id: 'wp-hw-sliding-doors',
    grammarNodeId: 'gram_b2_third_mixed_conditionals',
    level: 'B2',
    titleRu: 'Эффект бабочки: одно решение в прошлом',
    taskRu:
      'Вспомни поворотный момент в прошлом и напиши 4 предложения: 2 в Third Conditional (как сложилось бы прошлое) и 2 в Mixed Conditional (как бы выглядела твоя жизнь сейчас — с маркером now/today).',
    minWords: 30,
    targetMarkers: ['if', 'had', 'would have', 'would', 'now'],
    rubricRu: [
      'Внутри if-части везде стоит Past Perfect (had + V3), без would have',
      'Для последствий в прошлом использовано would have + V3',
      'Для последствий прямо сейчас (now/today) использовано would + V1',
    ],
  },
  {
    id: 'wp-hw-project-postmortem',
    grammarNodeId: 'gram_b2_third_mixed_conditionals',
    level: 'B2',
    titleRu: 'Разбор неудачного дня или срыва дедлайна',
    taskRu:
      'Опиши короткий постмортем (4 предложения): что можно было бы сделать иначе в прошлом (If we had double-checked / backed up...) и к какому результату тогда или сегодня это бы привело.',
    minWords: 28,
    targetMarkers: ['if', 'had', "hadn't", 'would have', 'today'],
    rubricRu: [
      'После would have везде стоит третья форма глагола (V3)',
      'Нет ошибки If I would have...',
      'Логично разделены прошлые и настоящие последствия',
    ],
  },
  {
    id: 'wp-hw-three-wishes',
    grammarNodeId: 'gram_b2_wishes_regrets',
    level: 'B2',
    titleRu: 'Три желания: настоящее, прошлое и привычки',
    taskRu:
      'Напиши 4 предложения с I wish / If only: одно желание о настоящем (Past Simple / could), одно сожаление о прошлом (had + V3) и одно пожелание к погоде или окружающим (would + V1).',
    minWords: 28,
    targetMarkers: ['i wish', 'if only', 'had', 'could', 'would'],
    rubricRu: [
      'Для желания о настоящем время сдвинуто в Past Simple / were / could',
      'Для сожаления о прошлом использован Past Perfect (had / hadn’t + V3)',
      'Would после I wish использовано для внешнего субъекта, а не для самого себя',
    ],
  },
  {
    id: 'wp-hw-advice-to-younger-self',
    grammarNodeId: 'gram_b2_wishes_regrets',
    level: 'B2',
    titleRu: 'Письмо себе пять лет назад',
    taskRu:
      'Напиши 4–5 предложений о вещах, которые ты бы хотел знать или сделать раньше, используя I wish I had..., I wish I hadn’t... и If only I had known...',
    minWords: 28,
    targetMarkers: ['i wish', 'if only', 'had', "hadn't", 'known'],
    rubricRu: [
      'Все сожаления о прошлом построены через had / hadn’t + V3',
      'Не использован Present Simple или will после I wish',
      'Неправильные глаголы после had стоят в третьей форме (known, taken, bought)',
    ],
  },
];

export function getWritingPromptById(id: string): WritingPrompt | undefined {
  return WRITING_PROMPTS.find((p) => p.id === id);
}
