import { describe, expect, it } from 'vitest';
import type { MorphDrill, MicroTranslateDrill } from '../src/content/schemas';
import { buildWordDiff, checkDialogueGap, checkDrillAnswer } from '../src/core/evaluator/checker';

const morphDrill: MorphDrill = {
  id: 'test-morph-natural-diff',
  type: 'morph_drill',
  grammarNodeId: 'gram_past_vs_perf',
  lexemeIds: ['lex-buy'],
  difficulty: 1,
  promptRu: 'Сделайте отрицание',
  sourceSentence: 'They bought a new laptop yesterday.',
  instructionRu: 'Преобразуйте в отрицание.',
  canonicalAnswer: "They didn't buy a new laptop yesterday.",
  acceptedAnswers: ["They didn't buy a new laptop yesterday."],
  explanationRu: "В отрицании Past Simple используется didn't + V1.",
};

const translateDrill: MicroTranslateDrill = {
  id: 'test-tr-natural-diff',
  type: 'micro_translate',
  grammarNodeId: 'gram_past_vs_perf',
  lexemeIds: ['lex-buy'],
  difficulty: 1,
  promptRu: 'Переведите',
  sourceRu: 'Я ещё не видел этот фильм.',
  canonicalAnswer: "I haven't seen this movie yet.",
  acceptedAnswers: ["I haven't seen this movie yet."],
  explanationRu: 'Present Perfect для опыта к настоящему моменту.',
};

describe('natural contraction-preserving diff & softWarningRu', () => {
  it('keeps matched contractions intact instead of expanding to + did + not', () => {
    const res = checkDrillAnswer(morphDrill, {
      type: 'morph_drill',
      text: "They didn't bought a new laptop yesterday",
    });

    expect(res.isCorrect).toBe(false);
    expect(res.diff).toBeDefined();

    const texts = res.diff!.map((t) => `${t.status}:${t.text}`);
    expect(texts).toContain("equal:didn't");
    expect(texts).toContain('extra:bought');
    expect(texts).toContain('missing:buy');
    expect(texts.some((t) => t.endsWith(':did') || t.endsWith(':not'))).toBe(false);
  });

  it('treats expanded form as equal to contracted canonical form in diff', () => {
    const diff = buildWordDiff(
      'They did not bought a new laptop yesterday',
      "They didn't buy a new laptop yesterday."
    );
    expect(diff.some((t) => t.status === 'equal' && t.text === "didn't")).toBe(true);
    expect(diff.some((t) => t.status === 'extra' && t.text === 'bought')).toBe(true);
    expect(diff.some((t) => t.status === 'missing' && t.text === 'buy')).toBe(true);
  });

  it('returns softWarningRu without failing when apostrophe is omitted', () => {
    const res = checkDrillAnswer(morphDrill, {
      type: 'morph_drill',
      text: 'They didnt buy a new laptop yesterday',
    });
    expect(res.isCorrect).toBe(true);
    expect(res.diff).toBeUndefined();
    expect(res.softWarningRu).toContain("didn't");

    const trRes = checkDrillAnswer(translateDrill, {
      type: 'micro_translate',
      text: 'I havent seen this movie yet',
    });
    expect(trRes.isCorrect).toBe(true);
    expect(trRes.softWarningRu).toContain("haven't");
  });

  it('does not attach softWarningRu when apostrophe is properly written or expanded', () => {
    const proper = checkDrillAnswer(morphDrill, {
      type: 'morph_drill',
      text: "They didn't buy a new laptop yesterday",
    });
    expect(proper.isCorrect).toBe(true);
    expect(proper.softWarningRu).toBeUndefined();

    const expanded = checkDrillAnswer(morphDrill, {
      type: 'morph_drill',
      text: 'They did not buy a new laptop yesterday',
    });
    expect(expanded.isCorrect).toBe(true);
    expect(expanded.softWarningRu).toBeUndefined();
  });

  it('supports softWarningRu on dialogue input gaps', () => {
    const res = checkDialogueGap(
      {
        mode: 'input',
        canonicalAnswer: "don't have to",
        acceptedAnswers: ["don't have to"],
        explanationRu: 'Отсутствие обязанности.',
      },
      { mode: 'input', text: 'dont have to' }
    );
    expect(res.isCorrect).toBe(true);
    expect(res.softWarningRu).toContain("don't");
  });
});
