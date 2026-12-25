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

const AMBIGUOUS_S_CONTRACTIONS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bhe's\b/g, 'he has'],
  [/\bshe's\b/g, 'she has'],
  [/\bit's\b/g, 'it has'],
  [/\bthat's\b/g, 'that has'],
  [/\bthere's\b/g, 'there has'],
  [/\bwhat's\b/g, 'what has'],
  [/\bwho's\b/g, 'who has'],
];

/**
 * Приводит типографские апострофы и пробелы к стандартным ASCII-символам.
 */
export function normalizeTypography(input: string): string {
  return input
    .replace(/[\u2018\u2019\u201B\u02BC\u0060\u00B4]/g, "'")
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
 * Основная нормализация строки для сравнения ответов:
 * регистр, типографические апострофы, пунктуация, лишние пробелы и сокращения.
 */
export function normalizeAnswer(input: string): string {
  const lower = normalizeTypography(input).toLowerCase();
  const expanded = applyContractions(lower, CONTRACTION_MAP);
  return stripPunctuationAndSpaces(expanded);
}

/**
 * Возвращает множество нормализованных представлений строки,
 * учитывая неоднозначность `'s` (is vs has), например `he's written` -> `he has written`.
 */
export function getNormalizedVariants(input: string): string[] {
  const lower = normalizeTypography(input).toLowerCase();
  const primary = stripPunctuationAndSpaces(applyContractions(lower, CONTRACTION_MAP));
  const hasVariant = stripPunctuationAndSpaces(
    applyContractions(applyContractions(lower, AMBIGUOUS_S_CONTRACTIONS), CONTRACTION_MAP)
  );
  if (hasVariant !== primary) {
    return [primary, hasVariant];
  }
  return [primary];
}

/**
 * Проверяет эквивалентность двух строк после нормализации.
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
