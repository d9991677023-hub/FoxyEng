import type { ContentPack, Lexeme, VerbContextExample, VerbPattern } from '../../content/schemas';
import { areAnswersEquivalent } from '../evaluator/normalizer';
import { isCardDue, makeCardId, type StoredCard } from '../fsrs/scheduler';

export type VerbTrainerMode = 'forms' | 'context';
export type VerbPatternFilter = 'ALL' | 'AAA' | 'ABB' | 'ABC' | 'IAU';

export interface IrregularVerbItem {
  lexeme: Lexeme;
  v1: string;
  v2: string;
  v3: string;
  acceptedV2: string[];
  acceptedV3: string[];
  pattern: VerbPattern;
  ipa: string;
  collocations: string[];
  contextExamples: VerbContextExample[];
  audioFormsKey: string;
}

export interface VerbDrillPrompt {
  uid: string;
  verb: IrregularVerbItem;
  mode: VerbTrainerMode;
  gapSentence?: string;
  translationRu?: string;
  expectedForm?: string;
  expectedTense?: 'v2' | 'v3';
  isRetry: boolean;
}

export interface VerbFormsCheckResult {
  isCorrect: boolean;
  v2Correct: boolean;
  v3Correct: boolean;
  expectedV2: string;
  expectedV3: string;
}

export interface VerbContextCheckResult {
  isCorrect: boolean;
  expectedForm: string;
}

/**
 * Определяет фонетический паттерн неправильного глагола, если он не задан явно.
 */
export function inferVerbPattern(v1: string, v2: string, v3: string): VerbPattern {
  const a = v1.toLowerCase();
  const b = v2.toLowerCase();
  const c = v3.toLowerCase();
  if (a === b && b === c) return 'AAA';
  if (b === c && a !== b) return 'ABB';
  if (a !== b && b !== c && a !== c) {
    if (a.includes('i') && b.includes('a') && c.includes('u')) {
      return 'IAU';
    }
    return 'ABC';
  }
  return 'OTHER';
}

function toIrregularVerbItem(lexeme: Lexeme): IrregularVerbItem | null {
  if (lexeme.pos !== 'verb') return null;
  if (!lexeme.tags.includes('irregular') && !lexeme.verbPattern) return null;
  const v2 = lexeme.forms?.past;
  const v3 = lexeme.forms?.pastParticiple;
  if (!v2 || !v3) return null;

  const pattern = lexeme.verbPattern ?? inferVerbPattern(lexeme.lemma, v2, v3);
  const acceptedV2 = lexeme.acceptedV2 && lexeme.acceptedV2.length > 0 ? lexeme.acceptedV2 : [v2];
  const acceptedV3 = lexeme.acceptedV3 && lexeme.acceptedV3.length > 0 ? lexeme.acceptedV3 : [v3];

  const fallbackExamples: VerbContextExample[] = [
    {
      sentence: lexeme.exampleEn,
      translationRu: lexeme.exampleRu,
      tense: 'v2',
    },
  ];

  return {
    lexeme,
    v1: lexeme.lemma,
    v2,
    v3,
    acceptedV2,
    acceptedV3,
    pattern,
    ipa: lexeme.ipa ?? lexeme.transcription ?? '',
    collocations: lexeme.collocations ?? [],
    contextExamples:
      lexeme.contextExamples && lexeme.contextExamples.length > 0
        ? lexeme.contextExamples
        : fallbackExamples,
    audioFormsKey: `verb-${lexeme.id}-forms`,
  };
}

/**
 * Собирает единый дедуплицированный список неправильных глаголов из всех активных паков.
 * При совпадении lemma предпочитает запись с богатыми метаданными (verbPattern + contextExamples).
 */
export function collectIrregularVerbs(packs: ContentPack[]): IrregularVerbItem[] {
  const byLemma = new Map<string, IrregularVerbItem>();

  for (const pack of packs) {
    for (const lexeme of pack.lexemes) {
      const item = toIrregularVerbItem(lexeme);
      if (!item) continue;

      const key = item.v1.toLowerCase();
      const existing = byLemma.get(key);
      if (!existing) {
        byLemma.set(key, item);
        continue;
      }

      const itemScore =
        (item.lexeme.verbPattern ? 4 : 0) +
        (item.contextExamples.some((ex) => ex.gapSentence) ? 4 : 0) +
        item.collocations.length;
      const existingScore =
        (existing.lexeme.verbPattern ? 4 : 0) +
        (existing.contextExamples.some((ex) => ex.gapSentence) ? 4 : 0) +
        existing.collocations.length;

      if (itemScore > existingScore) {
        byLemma.set(key, item);
      }
    }
  }

  return Array.from(byLemma.values()).sort((a, b) => a.v1.localeCompare(b.v1));
}

export function filterVerbsByPattern(
  verbs: IrregularVerbItem[],
  pattern: VerbPatternFilter
): IrregularVerbItem[] {
  if (pattern === 'ALL') return verbs;
  return verbs.filter((v) => v.pattern === pattern);
}

/**
 * Формирует серию из 8–10 неправильных глаголов с приоритетом due-карточек ts-fsrs.
 */
export function buildVerbTrainingSession(params: {
  verbs: IrregularVerbItem[];
  cards: StoredCard[];
  mode: VerbTrainerMode;
  pattern?: VerbPatternFilter;
  limit?: number;
  now?: Date;
}): VerbDrillPrompt[] {
  const now = params.now ?? new Date();
  const limit = params.limit ?? 8;
  const cardById = new Map(params.cards.map((c) => [c.id, c]));

  let pool = filterVerbsByPattern(params.verbs, params.pattern ?? 'ALL');
  if (params.mode === 'context') {
    const withGaps = pool.filter((v) =>
      v.contextExamples.some((ex) => Boolean(ex.gapSentence && ex.expectedForm))
    );
    if (withGaps.length > 0) {
      pool = withGaps;
    }
  }

  const prioritized = [...pool].sort((a, b) => {
    const cardA = cardById.get(makeCardId('lexeme', a.lexeme.id));
    const cardB = cardById.get(makeCardId('lexeme', b.lexeme.id));
    const dueA = !cardA || isCardDue(cardA, now) ? 0 : 1;
    const dueB = !cardB || isCardDue(cardB, now) ? 0 : 1;
    if (dueA !== dueB) return dueA - dueB;
    const timeA = cardA ? Date.parse(cardA.due) : 0;
    const timeB = cardB ? Date.parse(cardB.due) : 0;
    return timeA - timeB;
  });

  return prioritized.slice(0, limit).map((verb, idx) => {
    if (params.mode === 'context') {
      const ex =
        verb.contextExamples.find((e) => Boolean(e.gapSentence && e.expectedForm)) ??
        verb.contextExamples[0];
      return {
        uid: `verb-ctx-${verb.lexeme.id}-${idx}`,
        verb,
        mode: 'context',
        gapSentence: ex?.gapSentence ?? `${verb.v1} (___)`,
        translationRu: ex?.translationRu ?? verb.lexeme.exampleRu,
        expectedForm: ex?.expectedForm ?? (ex?.tense === 'v3' ? verb.v3 : verb.v2),
        expectedTense: ex?.tense ?? 'v2',
        isRetry: false,
      };
    }

    return {
      uid: `verb-forms-${verb.lexeme.id}-${idx}`,
      verb,
      mode: 'forms',
      isRetry: false,
    };
  });
}

export function checkVerbFormsAnswer(
  verb: IrregularVerbItem,
  inputV2: string,
  inputV3: string
): VerbFormsCheckResult {
  const v2Correct = verb.acceptedV2.some((ans) => areAnswersEquivalent(inputV2, ans));
  const v3Correct = verb.acceptedV3.some((ans) => areAnswersEquivalent(inputV3, ans));
  return {
    isCorrect: v2Correct && v3Correct,
    v2Correct,
    v3Correct,
    expectedV2: verb.acceptedV2.join(' / '),
    expectedV3: verb.acceptedV3.join(' / '),
  };
}

export function checkVerbContextAnswer(
  prompt: VerbDrillPrompt,
  input: string
): VerbContextCheckResult {
  const accepted =
    prompt.expectedTense === 'v3' ? prompt.verb.acceptedV3 : prompt.verb.acceptedV2;
  const fallback = prompt.expectedForm ?? (prompt.expectedTense === 'v3' ? prompt.verb.v3 : prompt.verb.v2);
  const candidates = accepted.length > 0 ? accepted : [fallback];
  const isCorrect = candidates.some((ans) => areAnswersEquivalent(input, ans));
  return {
    isCorrect,
    expectedForm: fallback,
  };
}

export function enqueueVerbRetry(
  queue: VerbDrillPrompt[],
  prompt: VerbDrillPrompt,
  retryIndex: number
): VerbDrillPrompt[] {
  return [
    ...queue,
    {
      ...prompt,
      uid: `${prompt.uid}-retry-${retryIndex}`,
      isRetry: true,
    },
  ];
}
