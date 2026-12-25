export interface HighlightSegment {
  before: string;
  match: string;
  after: string;
}

export interface FormulaGlossaryEntry {
  symbol: string;
  titleRu: string;
  explanationRu: string;
  exampleEn: string;
}

export const FORMULA_GLOSSARY: readonly FormulaGlossaryEntry[] = [
  {
    symbol: 'S',
    titleRu: 'Подлежащее (Subject)',
    explanationRu: 'Кто или что совершает действие: местоимение или существительное.',
    exampleEn: 'I, she, my colleague, the train',
  },
  {
    symbol: 'V1',
    titleRu: 'Начальная форма глагола',
    explanationRu: 'Словарная форма без окончаний (инфинитив без to).',
    exampleEn: 'go, work, buy, be',
  },
  {
    symbol: 'V2',
    titleRu: 'Прошедшая форма (Past Simple)',
    explanationRu: 'У правильных глаголов +ed, у неправильных — 2-я колонка таблицы.',
    exampleEn: 'worked, went, bought, was/were',
  },
  {
    symbol: 'V3',
    titleRu: 'Причастие прошедшего времени',
    explanationRu: 'Нужна для Perfect (have/has/had + V3) и Passive (be + V3).',
    exampleEn: 'worked, gone, bought, written',
  },
  {
    symbol: 'V-ing',
    titleRu: 'Форма с -ing (Continuous / Герундий)',
    explanationRu: 'Показывает процесс (is working) или действие как существительное (swimming).',
    exampleEn: 'going, working, writing',
  },
  {
    symbol: 'to V1',
    titleRu: 'Инфинитив с частицей to',
    explanationRu: 'Ставится для цели («чтобы») и после части глаголов (decide, manage).',
    exampleEn: 'to go, to finish, to book',
  },
];

function normalizeApostrophesForMatch(value: string): string {
  return value.replace(/[\u2018\u2019\u201A\u201B\u2032\u02BC\u0060\u00B4]/g, "'");
}

/**
 * Находит первое вхождение ключевого фрагмента (highlight) в предложении
 * без учёта регистра и вида апострофов, возвращая исходные подстроки для подсветки в UI.
 */
export function splitHighlightedSentence(
  sentence: string,
  highlight: string
): HighlightSegment | null {
  const cleanHighlight = highlight.trim();
  if (!sentence || !cleanHighlight) return null;

  const normSentence = normalizeApostrophesForMatch(sentence).toLowerCase();
  const normHighlight = normalizeApostrophesForMatch(cleanHighlight).toLowerCase();
  const idx = normSentence.indexOf(normHighlight);
  if (idx === -1) return null;

  const end = idx + normHighlight.length;
  return {
    before: sentence.slice(0, idx),
    match: sentence.slice(idx, end),
    after: sentence.slice(end),
  };
}

export function getTheoryFormAudioKey(nodeId: string, index: number): string {
  return `gram-${nodeId}-form-${index}`;
}

export function getTheoryPairAudioKey(
  nodeId: string,
  index: number,
  side: 'left' | 'right'
): string {
  return `gram-${nodeId}-pair-${index}-${side}`;
}

export function getTheoryExampleAudioKey(nodeId: string, index: number): string {
  return `gram-${nodeId}-ex-${index}`;
}
