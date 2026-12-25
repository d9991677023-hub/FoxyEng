import type { DrillTemplate, ErrorSpottingDrill } from '../../content/schemas';
import {
  areAnswersEquivalent,
  findMissingApostropheHint,
  getNormalizedVariants,
  normalizeAnswer,
  normalizeTypography,
  tokenizeSurfaceWords,
} from './normalizer';

export type DiffStatus = 'equal' | 'missing' | 'extra' | 'wrong';

export interface DiffToken {
  text: string;
  status: DiffStatus;
}

export type DrillAnswer =
  | { type: 'contrast_cloze'; optionId: string }
  | { type: 'morph_drill'; text: string }
  | { type: 'tile_builder'; tokens: string[] }
  | { type: 'error_spotting'; tokenIndex: number; tokenEndIndex?: number; correction: string }
  | { type: 'micro_translate'; text: string };

/**
 * Собирает корректное английское предложение для error_spotting,
 * заменяя весь ошибочный диапазон [errorIndex..errorEndIndex] на correctCorrection.
 */
export function resolveErrorSpottingSentence(drill: ErrorSpottingDrill): string {
  const endIndex = drill.errorEndIndex ?? drill.errorIndex;
  return [
    ...drill.tokens.slice(0, drill.errorIndex),
    drill.correctCorrection,
    ...drill.tokens.slice(endIndex + 1),
  ]
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface CheckResult {
  isCorrect: boolean;
  expectedDisplay: string;
  userDisplay: string;
  feedbackRu: string;
  softWarningRu?: string;
  diff?: DiffToken[];
  selectedOptionExplanationRu?: string;
}

export interface AmbiguousContractionEntry {
  expansions: readonly string[];
  canonical: string;
}

/**
 * Контекстная карта неоднозначных сокращений без апострофа.
 * В отличие от `normalizer.ts`, подстановка выполняется в `checker.ts` ТОЛЬКО при
 * совпадении с развёрнутой парой в эталоне и подходящем синтаксическом контексте,
 * чтобы не ломать обычную лексику (`its leg`, `he is ill`, `they were late`).
 */
export const AMBIGUOUS_NO_APOSTROPHE_MAP: Readonly<Record<string, AmbiguousContractionEntry>> = {
  its: { expansions: ['it is', 'it has'], canonical: "it's" },
  ill: { expansions: ['i will'], canonical: "I'll" },
  well: { expansions: ['we will'], canonical: "we'll" },
  were: { expansions: ['we are'], canonical: "we're" },
  hell: { expansions: ['he will'], canonical: "he'll" },
  shed: { expansions: ['she would', 'she had'], canonical: "she'd" },
  id: { expansions: ['i would', 'i had'], canonical: "I'd" },
  wed: { expansions: ['we would', 'we had'], canonical: "we'd" },
  hes: { expansions: ['he is', 'he has'], canonical: "he's" },
  shes: { expansions: ['she is', 'she has'], canonical: "she's" },
};

const SUBJECT_PRONOUNS = new Set([
  'i',
  'you',
  'he',
  'she',
  'it',
  'we',
  'they',
  'there',
  'who',
]);

const NON_CONTRACTION_PREV_WORDS = new Set([
  ...SUBJECT_PRONOUNS,
  // связки, вспомогательные и модальные глаголы
  'am',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'do',
  'does',
  'did',
  'have',
  'has',
  'had',
  'will',
  'would',
  'can',
  'could',
  'should',
  'must',
  'may',
  'might',
  'feel',
  'feels',
  'felt',
  'look',
  'looks',
  'looked',
  'seem',
  'seems',
  'seemed',
  'become',
  'becomes',
  'became',
  'get',
  'gets',
  'got',
  'stay',
  'stays',
  'stayed',
  'sound',
  'sounds',
  'sounded',
  // детерминаторы, притяжательные, предлоги и усилители
  'a',
  'an',
  'the',
  'my',
  'your',
  'his',
  'her',
  'its',
  'our',
  'their',
  'this',
  'these',
  'those',
  'some',
  'any',
  'no',
  'every',
  'in',
  'on',
  'at',
  'to',
  'for',
  'with',
  'of',
  'from',
  'by',
  'about',
  'into',
  'very',
  'so',
  'too',
  'quite',
  'really',
]);

const ITS_CLAUSE_INTRODUCERS = new Set([
  'that',
  'if',
  'when',
  'while',
  'because',
  'since',
  'as',
  'although',
  'though',
  'unless',
  'until',
  'and',
  'but',
  'or',
  'so',
  'yet',
  'then',
  'now',
  'think',
  'thought',
  'know',
  'knew',
  'believe',
  'hope',
  'sure',
  'afraid',
  'guess',
  'mean',
  'said',
  'say',
  'says',
  'told',
  'maybe',
  'perhaps',
  'probably',
  'actually',
  'really',
  'honestly',
  'clearly',
  'obviously',
  'fortunately',
  'unfortunately',
  'yes',
  'no',
  'oh',
  'well',
  'hey',
  'hi',
  'hello',
  'sorry',
  'please',
  'look',
  'listen',
  'wait',
  'okay',
  'ok',
]);

interface SurfaceTokenContext {
  surface: string;
  norm: string;
  ambiguousKey?: string;
  hasClauseBreakBefore: boolean;
  prevNorm: string | undefined;
  nextNorm: string | undefined;
}

const SURFACE_STREAM_RE = /[A-Za-z0-9']+|[,;:—–.!?()[\]{}…]+/g;

function extractSurfaceContexts(input: string): SurfaceTokenContext[] {
  const cleaned = normalizeTypography(input);
  const rawTokens: Array<{ surface: string; hasClauseBreakBefore: boolean }> = [];
  let sawBreak = true;

  for (const match of cleaned.matchAll(SURFACE_STREAM_RE)) {
    const part = match[0];
    if (!part) continue;
    if (/^[,;:—–.!?()[\]{}…]+$/.test(part)) {
      sawBreak = true;
      continue;
    }
    const surface = part.replace(/^'+|'+$/g, '');
    if (surface.length === 0) continue;
    rawTokens.push({ surface, hasClauseBreakBefore: sawBreak });
    sawBreak = false;
  }

  return rawTokens.map((item, idx) => {
    const prev = rawTokens[idx - 1];
    const next = rawTokens[idx + 1];
    const lowerSurface = item.surface.toLowerCase();
    const hasApostrophe = lowerSurface.includes("'");
    const ambiguousKey =
      !hasApostrophe && Object.prototype.hasOwnProperty.call(AMBIGUOUS_NO_APOSTROPHE_MAP, lowerSurface)
        ? lowerSurface
        : undefined;
    return {
      surface: item.surface,
      norm: normalizeAnswer(item.surface),
      ambiguousKey,
      hasClauseBreakBefore: item.hasClauseBreakBefore,
      prevNorm: prev ? normalizeAnswer(prev.surface) : undefined,
      nextNorm: next ? normalizeAnswer(next.surface) : undefined,
    };
  });
}

function canTreatAsAmbiguousContraction(ctx: SurfaceTokenContext): boolean {
  if (!ctx.ambiguousKey) return false;
  const key = ctx.ambiguousKey;

  if (key === 'its') {
    return (
      ctx.hasClauseBreakBefore ||
      (ctx.prevNorm !== undefined && ITS_CLAUSE_INTRODUCERS.has(ctx.prevNorm))
    );
  }

  // Для всех остальных неоднозначных сокращений (ill, well, were, hell, shed, id, wed, hes, shes)
  // требуем отсутствие явного не-сокращаемого левого контекста (подлежащее, связка, детерминатор)
  // и наличие следующего слова (не конец фразы, как в `He is ill` / `She plays well`).
  if (!ctx.nextNorm) {
    return false;
  }
  if (!ctx.hasClauseBreakBefore && ctx.prevNorm !== undefined) {
    if (NON_CONTRACTION_PREV_WORDS.has(ctx.prevNorm)) {
      return false;
    }
  }
  return true;
}

function buildSoftApostropheWarning(
  userInput: string,
  matchedAmbiguousKeys: readonly string[] = []
): string | undefined {
  if (matchedAmbiguousKeys.includes('its')) {
    return "Засчитано! Здесь нужно сокращение с апострофом: it's (its — «его/её»).";
  }
  const firstKey = matchedAmbiguousKeys[0];
  if (firstKey) {
    const entry = AMBIGUOUS_NO_APOSTROPHE_MAP[firstKey];
    if (entry) {
      return `Засчитано! В письменной речи не забывайте апостроф: ${entry.canonical}`;
    }
  }
  const suggested = findMissingApostropheHint(userInput);
  if (!suggested) return undefined;
  return `Засчитано! В письменной речи не забывайте апостроф: ${suggested}`;
}

function matchContextualAlignment(
  actualContexts: readonly SurfaceTokenContext[],
  expectedTokens: readonly string[]
): string[] | null {
  const expandedActual: Array<{ norm: string; ambiguousKey?: string; allowAmbiguous: boolean }> = [];
  for (const ctx of actualContexts) {
    if (!ctx.norm) continue;
    const allow = canTreatAsAmbiguousContraction(ctx);
    const parts = ctx.norm.split(' ').filter(Boolean);
    parts.forEach((part, idx) => {
      expandedActual.push({
        norm: part,
        ambiguousKey: idx === 0 && parts.length === 1 ? ctx.ambiguousKey : undefined,
        allowAmbiguous: allow && idx === 0 && parts.length === 1,
      });
    });
  }

  const m = expandedActual.length;
  const n = expectedTokens.length;
  const memo = new Map<string, string[] | null>();

  function dfs(i: number, j: number): string[] | null {
    if (i === m && j === n) return [];
    if (i >= m || j >= n) return null;
    const memoKey = `${i}:${j}`;
    if (memo.has(memoKey)) return memo.get(memoKey) ?? null;

    const act = expandedActual[i];
    const exp = expectedTokens[j];
    if (!act || exp === undefined) return null;

    if (act.norm === exp) {
      const rest = dfs(i + 1, j + 1);
      if (rest !== null) {
        memo.set(memoKey, rest);
        return rest;
      }
    }

    if (act.allowAmbiguous && act.ambiguousKey && j + 1 < n) {
      const entry = AMBIGUOUS_NO_APOSTROPHE_MAP[act.ambiguousKey];
      const pair = `${exp} ${expectedTokens[j + 1] ?? ''}`;
      if (entry && entry.expansions.includes(pair)) {
        const rest = dfs(i + 1, j + 2);
        if (rest !== null) {
          const result = [act.ambiguousKey, ...rest];
          memo.set(memoKey, result);
          return result;
        }
      }
    }

    memo.set(memoKey, null);
    return null;
  }

  return dfs(0, 0);
}

function matchAgainstAccepted(
  userInput: string,
  acceptedAnswers: readonly string[]
): { matched: boolean; ambiguousKeys: string[] } {
  for (const accepted of acceptedAnswers) {
    if (areAnswersEquivalent(userInput, accepted)) {
      return { matched: true, ambiguousKeys: [] };
    }
  }

  const actualContexts = extractSurfaceContexts(userInput);
  const hasCandidateAmbiguous = actualContexts.some((c) => canTreatAsAmbiguousContraction(c));
  if (!hasCandidateAmbiguous) {
    return { matched: false, ambiguousKeys: [] };
  }

  for (const accepted of acceptedAnswers) {
    const expectedVariants = getNormalizedVariants(accepted);
    for (const variant of expectedVariants) {
      const expectedTokens = variant ? variant.split(' ') : [];
      const matchedKeys = matchContextualAlignment(actualContexts, expectedTokens);
      if (matchedKeys !== null && matchedKeys.length > 0) {
        return { matched: true, ambiguousKeys: matchedKeys };
      }
    }
  }

  return { matched: false, ambiguousKeys: [] };
}

function surfacePairMatches(left: string, right: string): boolean {
  const normLeft = normalizeAnswer(left);
  const normRight = normalizeAnswer(right);
  return normLeft.length > 0 && normLeft === normRight;
}

function ambiguousMatchesSingleExpected(
  ctx: SurfaceTokenContext | undefined,
  expWord: string
): boolean {
  if (!ctx || !canTreatAsAmbiguousContraction(ctx) || !ctx.ambiguousKey) return false;
  const entry = AMBIGUOUS_NO_APOSTROPHE_MAP[ctx.ambiguousKey];
  if (!entry) return false;
  const expVariants = getNormalizedVariants(expWord);
  return expVariants.some((v) => entry.expansions.includes(v));
}

function ambiguousMatchesExpectedPair(
  ctx: SurfaceTokenContext | undefined,
  expFirst: string,
  expSecond: string
): boolean {
  if (!ctx || !canTreatAsAmbiguousContraction(ctx) || !ctx.ambiguousKey) return false;
  const entry = AMBIGUOUS_NO_APOSTROPHE_MAP[ctx.ambiguousKey];
  if (!entry) return false;
  const pairNorm = `${normalizeAnswer(expFirst)} ${normalizeAnswer(expSecond)}`;
  return entry.expansions.includes(pairNorm);
}

/**
 * Строит естественный пословный diff на основе LCS между ответом пользователя и эталоном.
 * Совпавшие сокращения (например, `didn't` == `didn’t` == `did not` == `didnt`,
 * а также контекстно допустимые неоднозначные вроде `Its` == `It is` / `It's`)
 * остаются в естественной форме эталона и НЕ разворачиваются в `+ did + not`.
 * - equal: слово или сокращение совпало
 * - missing: слово пропущено (есть в эталоне, нет в ответе)
 * - extra: лишнее/неверное слово (есть в ответе, нет в эталоне)
 */
export function buildWordDiff(actualText: string, expectedText: string): DiffToken[] {
  const actualContexts = extractSurfaceContexts(actualText);
  const actual = actualContexts.map((c) => c.surface);
  const expected = tokenizeSurfaceWords(expectedText);

  const m = actual.length;
  const n = expected.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array.from({ length: n + 1 }, () => 0)
  );

  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i];
    const nextRow = dp[i + 1];
    if (!row || !nextRow) continue;
    const actCtx = actualContexts[i];
    for (let j = n - 1; j >= 0; j--) {
      const actWord = actual[i] ?? '';
      const expWord = expected[j] ?? '';
      let best = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);

      if (surfacePairMatches(actWord, expWord) || ambiguousMatchesSingleExpected(actCtx, expWord)) {
        best = Math.max(best, (nextRow[j + 1] ?? 0) + 1);
      }
      if (i + 1 < m) {
        const actPair = `${actWord} ${actual[i + 1] ?? ''}`;
        if (areAnswersEquivalent(actPair, expWord)) {
          best = Math.max(best, (dp[i + 2]?.[j + 1] ?? 0) + 1);
        }
      }
      if (j + 1 < n) {
        const expSecond = expected[j + 1] ?? '';
        const expPair = `${expWord} ${expSecond}`;
        if (
          areAnswersEquivalent(actWord, expPair) ||
          ambiguousMatchesExpectedPair(actCtx, expWord, expSecond)
        ) {
          best = Math.max(best, (nextRow[j + 2] ?? 0) + 1);
        }
      }
      row[j] = best;
    }
  }

  const diff: DiffToken[] = [];
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    const actWord = actual[i];
    const expWord = expected[j];
    const actCtx = actualContexts[i];
    if (actWord === undefined || expWord === undefined) break;

    if (surfacePairMatches(actWord, expWord) || ambiguousMatchesSingleExpected(actCtx, expWord)) {
      diff.push({ text: expWord, status: 'equal' });
      i += 1;
      j += 1;
      continue;
    }

    if (i + 1 < m) {
      const actPair = `${actWord} ${actual[i + 1] ?? ''}`;
      if (
        areAnswersEquivalent(actPair, expWord) &&
        (dp[i + 2]?.[j + 1] ?? 0) + 1 === (dp[i]?.[j] ?? 0)
      ) {
        diff.push({ text: expWord, status: 'equal' });
        i += 2;
        j += 1;
        continue;
      }
    }

    if (j + 1 < n) {
      const expSecond = expected[j + 1] ?? '';
      const expPair = `${expWord} ${expSecond}`;
      if (
        (areAnswersEquivalent(actWord, expPair) ||
          ambiguousMatchesExpectedPair(actCtx, expWord, expSecond)) &&
        (dp[i + 1]?.[j + 2] ?? 0) + 1 === (dp[i]?.[j] ?? 0)
      ) {
        diff.push({ text: expWord, status: 'equal' });
        diff.push({ text: expSecond, status: 'equal' });
        i += 1;
        j += 2;
        continue;
      }
    }

    if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      diff.push({ text: actWord, status: 'extra' });
      i += 1;
    } else {
      diff.push({ text: expWord, status: 'missing' });
      j += 1;
    }
  }

  while (i < m) {
    const actWord = actual[i];
    if (actWord !== undefined) {
      diff.push({ text: actWord, status: 'extra' });
    }
    i += 1;
  }

  while (j < n) {
    const expWord = expected[j];
    if (expWord !== undefined) {
      diff.push({ text: expWord, status: 'missing' });
    }
    j += 1;
  }

  return diff;
}

function findClosestAcceptedAnswer(actual: string, accepted: string[], fallback: string): string {
  if (accepted.length === 0) return fallback;
  let best = accepted[0] ?? fallback;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const candidate of accepted) {
    const diff = buildWordDiff(actual, candidate);
    const penalty = diff.filter((t) => t.status !== 'equal').length;
    if (penalty < bestScore) {
      bestScore = penalty;
      best = candidate;
    }
  }
  return best;
}

/**
 * Единая точка проверки ответов для всех 5 типов упражнений.
 */
export function checkDrillAnswer(drill: DrillTemplate, answer: DrillAnswer): CheckResult {
  if (drill.type !== answer.type) {
    throw new Error(
      `Несоответствие типа ответа (${answer.type}) типу упражнения (${drill.type})`
    );
  }

  switch (drill.type) {
    case 'contrast_cloze': {
      const clozeAnswer = answer as Extract<DrillAnswer, { type: 'contrast_cloze' }>;
      const correctOption = drill.options.find((o) => o.isCorrect);
      const selectedOption = drill.options.find((o) => o.id === clozeAnswer.optionId);
      const isCorrect = Boolean(selectedOption?.isCorrect);
      return {
        isCorrect,
        expectedDisplay: correctOption?.text ?? '',
        userDisplay: selectedOption?.text ?? '',
        selectedOptionExplanationRu: selectedOption?.explanationRu,
        feedbackRu: selectedOption?.explanationRu ?? drill.explanationRu,
      };
    }

    case 'morph_drill': {
      const morphAnswer = answer as Extract<DrillAnswer, { type: 'morph_drill' }>;
      const match = matchAgainstAccepted(morphAnswer.text, drill.acceptedAnswers);
      if (match.matched) {
        return {
          isCorrect: true,
          expectedDisplay: drill.canonicalAnswer,
          userDisplay: morphAnswer.text.trim(),
          feedbackRu: drill.explanationRu,
          softWarningRu: buildSoftApostropheWarning(morphAnswer.text, match.ambiguousKeys),
        };
      }
      const closest = findClosestAcceptedAnswer(
        morphAnswer.text,
        drill.acceptedAnswers,
        drill.canonicalAnswer
      );
      return {
        isCorrect: false,
        expectedDisplay: closest,
        userDisplay: morphAnswer.text.trim(),
        feedbackRu: drill.explanationRu,
        diff: buildWordDiff(morphAnswer.text, closest),
      };
    }

    case 'tile_builder': {
      const tileAnswer = answer as Extract<DrillAnswer, { type: 'tile_builder' }>;
      const userJoined = tileAnswer.tokens.join(' ');
      const expectedJoined = drill.correctSequence.join(' ');
      const isCorrect = areAnswersEquivalent(userJoined, expectedJoined);
      return {
        isCorrect,
        expectedDisplay: expectedJoined,
        userDisplay: userJoined,
        feedbackRu: drill.explanationRu,
        diff: isCorrect ? undefined : buildWordDiff(userJoined, expectedJoined),
      };
    }

    case 'error_spotting': {
      const errAnswer = answer as Extract<DrillAnswer, { type: 'error_spotting' }>;
      const expectedStart = drill.errorIndex;
      const expectedEnd = drill.errorEndIndex ?? drill.errorIndex;
      const actualStart = Math.min(errAnswer.tokenIndex, errAnswer.tokenEndIndex ?? errAnswer.tokenIndex);
      const actualEnd = Math.max(errAnswer.tokenIndex, errAnswer.tokenEndIndex ?? errAnswer.tokenIndex);

      const expectedSpan = drill.tokens.slice(expectedStart, expectedEnd + 1).join(' ');
      const actualSpan = drill.tokens.slice(actualStart, actualEnd + 1).join(' ') || '—';
      const isMultiWord = expectedEnd > expectedStart;

      const exactSpanMatch = actualStart === expectedStart && actualEnd === expectedEnd;
      const partialInsideSpan =
        isMultiWord &&
        !exactSpanMatch &&
        actualStart >= expectedStart &&
        actualEnd <= expectedEnd;
      const spanMatches = exactSpanMatch || partialInsideSpan;

      const correctionMatches = areAnswersEquivalent(
        errAnswer.correction,
        drill.correctCorrection
      );
      const isCorrect = spanMatches && correctionMatches;

      let feedbackRu = drill.explanationRu;
      let softWarningRu: string | undefined;

      if (!spanMatches) {
        feedbackRu = isMultiWord
          ? `Ошибка была в конструкции «${expectedSpan}». ${drill.explanationRu}`
          : `Ошибка была в слове «${expectedSpan}». ${drill.explanationRu}`;
      } else if (!correctionMatches) {
        const optionReason = drill.correctionExplanations?.[errAnswer.correction];
        const foundLabel = isMultiWord ? 'Конструкция найдена верно' : 'Слово найдено верно';
        feedbackRu = optionReason
          ? `${foundLabel} («${expectedSpan}»). ${optionReason} Правильно: «${drill.correctCorrection}».`
          : `${foundLabel} («${expectedSpan}»), но нужное исправление — «${drill.correctCorrection}». ${drill.explanationRu}`;
      } else if (partialInsideSpan) {
        softWarningRu = `Засчитано! Здесь заменяется вся конструкция целиком: «${expectedSpan}» → «${drill.correctCorrection}».`;
      }

      return {
        isCorrect,
        expectedDisplay: `${expectedSpan} → ${drill.correctCorrection}`,
        userDisplay: `${actualSpan} → ${errAnswer.correction || '—'}`,
        feedbackRu,
        softWarningRu,
      };
    }

    case 'micro_translate': {
      const transAnswer = answer as Extract<DrillAnswer, { type: 'micro_translate' }>;
      const match = matchAgainstAccepted(transAnswer.text, drill.acceptedAnswers);
      if (match.matched) {
        return {
          isCorrect: true,
          expectedDisplay: drill.canonicalAnswer,
          userDisplay: transAnswer.text.trim(),
          feedbackRu: drill.explanationRu,
          softWarningRu: buildSoftApostropheWarning(transAnswer.text, match.ambiguousKeys),
        };
      }
      const closest = findClosestAcceptedAnswer(
        transAnswer.text,
        drill.acceptedAnswers,
        drill.canonicalAnswer
      );
      return {
        isCorrect: false,
        expectedDisplay: closest,
        userDisplay: transAnswer.text.trim(),
        feedbackRu: drill.explanationRu,
        diff: buildWordDiff(transAnswer.text, closest),
      };
    }
  }
}

export type DialogueGapAnswer =
  | { mode: 'choice'; optionId: string }
  | { mode: 'input'; text: string };

/**
 * Проверяет ответ в интерактивной реплике мини-диалога (choice / input)
 * с переиспользованием normalizer и естественного пословного diff.
 */
export function checkDialogueGap(
  gap: import('../../content/schemas').DialogueGap,
  answer: DialogueGapAnswer
): CheckResult {
  if (gap.mode !== answer.mode) {
    throw new Error(`Несоответствие режима ответа (${answer.mode}) режиму пропуска (${gap.mode})`);
  }

  if (gap.mode === 'choice') {
    const choiceAnswer = answer as Extract<DialogueGapAnswer, { mode: 'choice' }>;
    const correctOption = gap.options.find((o) => o.isCorrect);
    const selectedOption = gap.options.find((o) => o.id === choiceAnswer.optionId);
    const isCorrect = Boolean(selectedOption?.isCorrect);
    return {
      isCorrect,
      expectedDisplay: correctOption?.text ?? '',
      userDisplay: selectedOption?.text ?? '',
      selectedOptionExplanationRu: selectedOption?.feedbackRu,
      feedbackRu: selectedOption?.feedbackRu ?? correctOption?.feedbackRu ?? '',
    };
  }

  const inputAnswer = answer as Extract<DialogueGapAnswer, { mode: 'input' }>;
  const match = matchAgainstAccepted(inputAnswer.text, gap.acceptedAnswers);
  if (match.matched) {
    return {
      isCorrect: true,
      expectedDisplay: gap.canonicalAnswer,
      userDisplay: inputAnswer.text.trim(),
      feedbackRu: gap.explanationRu,
      softWarningRu: buildSoftApostropheWarning(inputAnswer.text, match.ambiguousKeys),
    };
  }

  const closest = findClosestAcceptedAnswer(
    inputAnswer.text,
    gap.acceptedAnswers,
    gap.canonicalAnswer
  );
  return {
    isCorrect: false,
    expectedDisplay: closest,
    userDisplay: inputAnswer.text.trim(),
    feedbackRu: gap.explanationRu,
    diff: buildWordDiff(inputAnswer.text, closest),
  };
}
