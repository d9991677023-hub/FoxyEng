const CONTRACTION_MAP: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bwon't\b/g, 'will not'],
  [/\bcan't\b/g, 'cannot'],
  [/\bcannot\b/g, 'can not'],
  [/\bshan't\b/g, 'shall not'],
  [/\bain't\b/g, 'am not'],
  [/\bdon't\b/g, 'do not'],
  [/\bdoesn't\b/g, 'does not'],
  [/\bdidn't\b/g, 'did not'],
  [/\bhaven't\b/g, 'have not'],
  [/\bhasn't\b/g, 'has not'],
  [/\bhadn't\b/g, 'had not'],
  [/\bisn't\b/g, 'is not'],
  [/\baren't\b/g, 'are not'],
  [/\bwasn't\b/g, 'was not'],
  [/\bweren't\b/g, 'were not'],
  [/\bwouldn't\b/g, 'would not'],
  [/\bcouldn't\b/g, 'could not'],
  [/\bshouldn't\b/g, 'should not'],
  [/\bmustn't\b/g, 'must not'],
  [/\bneedn't\b/g, 'need not'],
  [/\bi'm\b/g, 'i am'],
  [/\bi've\b/g, 'i have'],
  [/\bi'll\b/g, 'i will'],
  [/\bi'd\b/g, 'i would'],
  [/\byou're\b/g, 'you are'],
  [/\byou've\b/g, 'you have'],
  [/\byou'll\b/g, 'you will'],
  [/\byou'd\b/g, 'you would'],
  [/\bwe're\b/g, 'we are'],
  [/\bwe've\b/g, 'we have'],
  [/\bwe'll\b/g, 'we will'],
  [/\bwe'd\b/g, 'we would'],
  [/\bthey're\b/g, 'they are'],
  [/\bthey've\b/g, 'they have'],
  [/\bthey'll\b/g, 'they will'],
  [/\bthey'd\b/g, 'they would'],
  [/\bhe's\b/g, 'he is'],
  [/\bshe's\b/g, 'she is'],
  [/\bit's\b/g, 'it is'],
  [/\bhe'll\b/g, 'he will'],
  [/\bshe'll\b/g, 'she will'],
  [/\bit'll\b/g, 'it will'],
  [/\bhe'd\b/g, 'he would'],
  [/\bshe'd\b/g, 'she would'],
  [/\bthat's\b/g, 'that is'],
  [/\bthere's\b/g, 'there is'],
  [/\bhere's\b/g, 'here is'],
  [/\bwhat's\b/g, 'what is'],
  [/\bwho's\b/g, 'who is'],
  [/\bwhere's\b/g, 'where is'],
  [/\bwhen's\b/g, 'when is'],
  [/\bhow's\b/g, 'how is'],
  [/\blet's\b/g, 'let us'],
];

/**
 * Безопасный белый список сокращений без апострофа (для удобного ввода с телефона).
 * Строго НЕ включает слова, совпадающие с обычной лексикой:
 * its, ill, well, were, hell, shed, id, wed.
 */
const APOSTROPHE_FREE_ENTRIES: ReadonlyArray<{
  pattern: RegExp;
  withApostrophe: string;
  expanded: string;
}> = [
  // Отрицания
  { pattern: /\bdont\b/g, withApostrophe: "don't", expanded: 'do not' },
  { pattern: /\bdoesnt\b/g, withApostrophe: "doesn't", expanded: 'does not' },
  { pattern: /\bdidnt\b/g, withApostrophe: "didn't", expanded: 'did not' },
  { pattern: /\bhavent\b/g, withApostrophe: "haven't", expanded: 'have not' },
  { pattern: /\bhasnt\b/g, withApostrophe: "hasn't", expanded: 'has not' },
  { pattern: /\bhadnt\b/g, withApostrophe: "hadn't", expanded: 'had not' },
  { pattern: /\bisnt\b/g, withApostrophe: "isn't", expanded: 'is not' },
  { pattern: /\barent\b/g, withApostrophe: "aren't", expanded: 'are not' },
  { pattern: /\bwasnt\b/g, withApostrophe: "wasn't", expanded: 'was not' },
  { pattern: /\bwerent\b/g, withApostrophe: "weren't", expanded: 'were not' },
  { pattern: /\bwont\b/g, withApostrophe: "won't", expanded: 'will not' },
  { pattern: /\bcant\b/g, withApostrophe: "can't", expanded: 'can not' },
  { pattern: /\bwouldnt\b/g, withApostrophe: "wouldn't", expanded: 'would not' },
  { pattern: /\bcouldnt\b/g, withApostrophe: "couldn't", expanded: 'could not' },
  { pattern: /\bshouldnt\b/g, withApostrophe: "shouldn't", expanded: 'should not' },
  { pattern: /\bmustnt\b/g, withApostrophe: "mustn't", expanded: 'must not' },
  // Однозначные сокращения
  { pattern: /\bim\b/g, withApostrophe: "I'm", expanded: 'i am' },
  { pattern: /\byoure\b/g, withApostrophe: "you're", expanded: 'you are' },
  { pattern: /\btheyre\b/g, withApostrophe: "they're", expanded: 'they are' },
  { pattern: /\bive\b/g, withApostrophe: "I've", expanded: 'i have' },
  { pattern: /\byouve\b/g, withApostrophe: "you've", expanded: 'you have' },
  { pattern: /\bweve\b/g, withApostrophe: "we've", expanded: 'we have' },
  { pattern: /\btheyve\b/g, withApostrophe: "they've", expanded: 'they have' },
  { pattern: /\bthats\b/g, withApostrophe: "that's", expanded: 'that is' },
  { pattern: /\bwhats\b/g, withApostrophe: "what's", expanded: 'what is' },
  { pattern: /\bwhos\b/g, withApostrophe: "who's", expanded: 'who is' },
  { pattern: /\bwheres\b/g, withApostrophe: "where's", expanded: 'where is' },
  { pattern: /\bheres\b/g, withApostrophe: "here's", expanded: 'here is' },
  { pattern: /\btheres\b/g, withApostrophe: "there's", expanded: 'there is' },
];

const APOSTROPHE_FREE_CONTRACTION_MAP: ReadonlyArray<readonly [RegExp, string]> =
  APOSTROPHE_FREE_ENTRIES.map((entry) => [entry.pattern, entry.expanded]);

const AMBIGUOUS_S_CONTRACTIONS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bhe's\b/g, 'he has'],
  [/\bshe's\b/g, 'she has'],
  [/\bit's\b/g, 'it has'],
  [/\bthat's\b/g, 'that has'],
  [/\bthats\b/g, 'that has'],
  [/\bthere's\b/g, 'there has'],
  [/\btheres\b/g, 'there has'],
  [/\bwhat's\b/g, 'what has'],
  [/\bwhats\b/g, 'what has'],
  [/\bwho's\b/g, 'who has'],
  [/\bwhos\b/g, 'who has'],
];

/**
 * Приводит все варианты типографских апострофов, кавычек и пробелов к ASCII-символам.
 */
export function normalizeTypography(input: string): string {
  return input
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u02BC\u0060\u00B4]/g, "'")
    .replace(/[\u201C\u201D\u00AB\u00BB]/g, '"')
    .replace(/[\u00A0\u2000-\u200B\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u2013\u2014]/g, ' ');
}

function applyContractions(
  text: string,
  map: ReadonlyArray<readonly [RegExp, string]>
): string {
  let result = text;
  for (const [pattern, replacement] of map) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

function stripPunctuationAndSpaces(text: string): string {
  return text
    .replace(/[.,!?;:"()[\]{}…]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Находит первое сокращение из безопасного белого списка, введённое без апострофа,
 * и возвращает его корректное написание (например, `didn't`) для мягкой подсказки в UI.
 */
export function findMissingApostropheHint(input: string): string | null {
  const lower = normalizeTypography(input).toLowerCase();
  for (const entry of APOSTROPHE_FREE_ENTRIES) {
    entry.pattern.lastIndex = 0;
    if (entry.pattern.test(lower)) {
      entry.pattern.lastIndex = 0;
      return entry.withApostrophe;
    }
  }
  return null;
}

/**
 * Основная нормализация строки для сравнения ответов:
 * 1) регистр + унификация всех апострофов/кавычек в ASCII `'`;
 * 2) раскрытие стандартных сокращений с апострофом;
 * 3) раскрытие безопасного белого списка сокращений без апострофа;
 * 4) удаление оставшейся пунктуации и схлопывание пробелов.
 */
export function normalizeAnswer(input: string): string {
  const lower = normalizeTypography(input).toLowerCase();
  const expandedWithApostrophe = applyContractions(lower, CONTRACTION_MAP);
  const expandedAll = applyContractions(expandedWithApostrophe, APOSTROPHE_FREE_CONTRACTION_MAP);
  return stripPunctuationAndSpaces(expandedAll);
}

/**
 * Возвращает множество нормализованных представлений строки,
 * учитывая неоднозначность `'s` (is vs has), например `he's written` -> `he has written`.
 */
export function getNormalizedVariants(input: string): string[] {
  const lower = normalizeTypography(input).toLowerCase();
  const primary = stripPunctuationAndSpaces(
    applyContractions(applyContractions(lower, CONTRACTION_MAP), APOSTROPHE_FREE_CONTRACTION_MAP)
  );
  const hasVariant = stripPunctuationAndSpaces(
    applyContractions(
      applyContractions(
        applyContractions(lower, AMBIGUOUS_S_CONTRACTIONS),
        CONTRACTION_MAP
      ),
      APOSTROPHE_FREE_CONTRACTION_MAP
    )
  );
  if (hasVariant !== primary) {
    return [primary, hasVariant];
  }
  return [primary];
}

/**
 * Проверет эквивалентность двух строк после нормализации.
 */
export function areAnswersEquivalent(actual: string, expected: string): boolean {
  const actualVariants = getNormalizedVariants(actual);
  const expectedVariants = new Set(getNormalizedVariants(expected));
  return actualVariants.some((variant) => expectedVariants.has(variant));
}

/**
 * Разбивает строку на нормализованные токены-слова для пословного diff.
 */
export function tokenizeWords(input: string): string[] {
  const normalized = normalizeAnswer(input);
  if (!normalized) {
    return [];
  }
  return normalized.split(' ');
}

/**
 * Разбивает строку на естественные слова с сохранением внутренних апострофов
 * (например, `didn't`, `I've`), удаляя только внешнюю пунктуацию и нормализуя пробелы.
 */
export function tokenizeSurfaceWords(input: string): string[] {
  const cleaned = normalizeTypography(input)
    .replace(/[.,!?;:"()[\]{}…]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    return [];
  }
  return cleaned
    .split(' ')
    .map((token) => token.replace(/^'+|'+$/g, ''))
    .filter((token) => token.length > 0);
}
