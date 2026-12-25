import type { DrillTemplate } from '../../content/schemas';
import {
  areAnswersEquivalent,
  findMissingApostropheHint,
  normalizeAnswer,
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
  | { type: 'error_spotting'; tokenIndex: number; correction: string }
  | { type: 'micro_translate'; text: string };

export interface CheckResult {
  isCorrect: boolean;
  expectedDisplay: string;
  userDisplay: string;
  feedbackRu: string;
  softWarningRu?: string;
  diff?: DiffToken[];
  selectedOptionExplanationRu?: string;
}

function buildSoftApostropheWarning(userInput: string): string | undefined {
  const suggested = findMissingApostropheHint(userInput);
  if (!suggested) return undefined;
  return `Засчитано! В письменной речи не забывайте апостроф: ${suggested}`;
}

function surfacePairMatches(left: string, right: string): boolean {
  const normLeft = normalizeAnswer(left);
  const normRight = normalizeAnswer(right);
  return normLeft.length > 0 && normLeft === normRight;
}

/**
 * Строит естественный пословный diff на основе LCS между ответом пользователя и эталоном.
 * Совпавшие сокращения (например, `didn't` == `didn’t` == `did not` == `didnt`)
 * остаются в естественной форме эталона (`didn't`) и НЕ разворачиваются в `+ did + not`.
 * - equal: слово или сокращение совпало
 * - missing: слово пропущено (есть в эталоне, нет в ответе)
 * - extra: лишнее/неверное слово (есть в ответе, нет в эталоне)
 */
export function buildWordDiff(actualText: string, expectedText: string): DiffToken[] {
  const actual = tokenizeSurfaceWords(actualText);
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
    for (let j = n - 1; j >= 0; j--) {
      const actWord = actual[i] ?? '';
      const expWord = expected[j] ?? '';
      let best = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);

      if (surfacePairMatches(actWord, expWord)) {
        best = Math.max(best, (nextRow[j + 1] ?? 0) + 1);
      }
      if (i + 1 < m) {
        const actPair = `${actWord} ${actual[i + 1] ?? ''}`;
        if (areAnswersEquivalent(actPair, expWord)) {
          best = Math.max(best, (dp[i + 2]?.[j + 1] ?? 0) + 1);
        }
      }
      if (j + 1 < n) {
        const expPair = `${expWord} ${expected[j + 1] ?? ''}`;
        if (areAnswersEquivalent(actWord, expPair)) {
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
    if (actWord === undefined || expWord === undefined) break;

    if (surfacePairMatches(actWord, expWord)) {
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
      const expPair = `${expWord} ${expected[j + 1] ?? ''}`;
      if (
        areAnswersEquivalent(actWord, expPair) &&
        (dp[i + 1]?.[j + 2] ?? 0) + 1 === (dp[i]?.[j] ?? 0)
      ) {
        diff.push({ text: expWord, status: 'equal' });
        diff.push({ text: expected[j + 1] ?? '', status: 'equal' });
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
      const isCorrect = drill.acceptedAnswers.some((accepted) =>
        areAnswersEquivalent(morphAnswer.text, accepted)
      );
      if (isCorrect) {
        return {
          isCorrect: true,
          expectedDisplay: drill.canonicalAnswer,
          userDisplay: morphAnswer.text.trim(),
          feedbackRu: drill.explanationRu,
          softWarningRu: buildSoftApostropheWarning(morphAnswer.text),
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
      const wrongToken = drill.tokens[drill.errorIndex] ?? '';
      const indexMatches = errAnswer.tokenIndex === drill.errorIndex;
      const correctionMatches = areAnswersEquivalent(
        errAnswer.correction,
        drill.correctCorrection
      );
      const isCorrect = indexMatches && correctionMatches;

      let feedbackRu = drill.explanationRu;
      if (!indexMatches) {
        feedbackRu = `Ошибка была в слове «${wrongToken}». ${drill.explanationRu}`;
      } else if (!correctionMatches) {
        const optionReason = drill.correctionExplanations?.[errAnswer.correction];
        feedbackRu = optionReason
          ? `Слово найдено верно («${wrongToken}»). ${optionReason} Правильно: «${drill.correctCorrection}».`
          : `Слово найдено верно («${wrongToken}»), но нужное исправление — «${drill.correctCorrection}». ${drill.explanationRu}`;
      }

      return {
        isCorrect,
        expectedDisplay: `${wrongToken} → ${drill.correctCorrection}`,
        userDisplay: `${drill.tokens[errAnswer.tokenIndex] ?? '—'} → ${errAnswer.correction || '—'}`,
        feedbackRu,
      };
    }

    case 'micro_translate': {
      const transAnswer = answer as Extract<DrillAnswer, { type: 'micro_translate' }>;
      const isCorrect = drill.acceptedAnswers.some((accepted) =>
        areAnswersEquivalent(transAnswer.text, accepted)
      );
      if (isCorrect) {
        return {
          isCorrect: true,
          expectedDisplay: drill.canonicalAnswer,
          userDisplay: transAnswer.text.trim(),
          feedbackRu: drill.explanationRu,
          softWarningRu: buildSoftApostropheWarning(transAnswer.text),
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
  const isCorrect = gap.acceptedAnswers.some((accepted) =>
    areAnswersEquivalent(inputAnswer.text, accepted)
  );
  if (isCorrect) {
    return {
      isCorrect: true,
      expectedDisplay: gap.canonicalAnswer,
      userDisplay: inputAnswer.text.trim(),
      feedbackRu: gap.explanationRu,
      softWarningRu: buildSoftApostropheWarning(inputAnswer.text),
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
