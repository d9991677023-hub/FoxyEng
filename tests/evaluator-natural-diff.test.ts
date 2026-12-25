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

describe('contextual ambiguous apostrophe-free contractions in checker', () => {
  const makeTranslate = (id: string, canonical: string, accepted: string[] = [canonical]): MicroTranslateDrill => ({
    id,
    type: 'micro_translate',
    grammarNodeId: 'gram_future_will_vs_going_to',
    lexemeIds: ['lex-buy'],
    difficulty: 1,
    promptRu: 'Переведите',
    sourceRu: 'Тест',
    canonicalAnswer: canonical,
    acceptedAnswers: accepted,
    explanationRu: 'Пояснение.',
  });

  it('accepts Its / Ill / Were / Well / Hell / Id / Shed / Wed / Hes / Shes in contraction context with softWarningRu', () => {
    const itsRes = checkDrillAnswer(
      makeTranslate('t-its', 'It is going to rain.', ['It is going to rain.', "It's going to rain."]),
      { type: 'micro_translate', text: 'Its going to rain' }
    );
    expect(itsRes.isCorrect).toBe(true);
    expect(itsRes.softWarningRu).toContain("it's");
    expect(itsRes.softWarningRu).toContain('его/её');

    const illRes = checkDrillAnswer(
      makeTranslate('t-ill', 'I will call you tomorrow.'),
      { type: 'micro_translate', text: 'Ill call you tomorrow' }
    );
    expect(illRes.isCorrect).toBe(true);
    expect(illRes.softWarningRu).toContain("I'll");

    const wereRes = checkDrillAnswer(
      makeTranslate('t-were', 'We are leaving at 7.'),
      { type: 'micro_translate', text: 'Were leaving at 7' }
    );
    expect(wereRes.isCorrect).toBe(true);
    expect(wereRes.softWarningRu).toContain("we're");

    const wellRes = checkDrillAnswer(
      makeTranslate('t-well', 'We will meet at noon.'),
      { type: 'micro_translate', text: 'Well meet at noon' }
    );
    expect(wellRes.isCorrect).toBe(true);
    expect(wellRes.softWarningRu).toContain("we'll");

    const hellRes = checkDrillAnswer(
      makeTranslate('t-hell', 'He will arrive soon.'),
      { type: 'micro_translate', text: 'Hell arrive soon' }
    );
    expect(hellRes.isCorrect).toBe(true);
    expect(hellRes.softWarningRu).toContain("he'll");

    const idRes = checkDrillAnswer(
      makeTranslate('t-id', 'If I were you, I would choose this course.'),
      { type: 'micro_translate', text: 'If I were you, id choose this course' }
    );
    expect(idRes.isCorrect).toBe(true);
    expect(idRes.softWarningRu).toContain("I'd");

    const shedRes = checkDrillAnswer(
      makeTranslate('t-shed', 'She told me she would help.'),
      { type: 'micro_translate', text: 'She told me shed help' }
    );
    expect(shedRes.isCorrect).toBe(true);
    expect(shedRes.softWarningRu).toContain("she'd");

    const wedRes = checkDrillAnswer(
      makeTranslate('t-wed', 'We had already finished.'),
      { type: 'micro_translate', text: 'Wed already finished' }
    );
    expect(wedRes.isCorrect).toBe(true);
    expect(wedRes.softWarningRu).toContain("we'd");

    const hesRes = checkDrillAnswer(
      makeTranslate('t-hes', 'He has already left.'),
      { type: 'micro_translate', text: 'Hes already left' }
    );
    expect(hesRes.isCorrect).toBe(true);
    expect(hesRes.softWarningRu).toContain("he's");

    const shesRes = checkDrillAnswer(
      makeTranslate('t-shes', 'She is working now.'),
      { type: 'micro_translate', text: 'Shes working now' }
    );
    expect(shesRes.isCorrect).toBe(true);
    expect(shesRes.softWarningRu).toContain("she's");
  });

  it('accepts its after clause introducers (think, that, because, comma)', () => {
    const res = checkDrillAnswer(
      makeTranslate('t-think-its', "I think it's going to rain."),
      { type: 'micro_translate', text: 'I think its going to rain' }
    );
    expect(res.isCorrect).toBe(true);
    expect(res.softWarningRu).toContain("it's");
  });

  it('blocks false positives for ordinary vocabulary', () => {
    const itsVsExp = checkDrillAnswer(
      makeTranslate('neg-its-1', 'The dog hurt it is leg'),
      { type: 'micro_translate', text: 'The dog hurt its leg' }
    );
    expect(itsVsExp.isCorrect).toBe(false);

    const expVsIts = checkDrillAnswer(
      makeTranslate('neg-its-2', 'The dog hurt its leg'),
      { type: 'micro_translate', text: 'The dog hurt it is leg' }
    );
    expect(expVsIts.isCorrect).toBe(false);

    const illNeg = checkDrillAnswer(
      makeTranslate('neg-ill', 'He is i will'),
      { type: 'micro_translate', text: 'He is ill' }
    );
    expect(illNeg.isCorrect).toBe(false);

    const wereNeg = checkDrillAnswer(
      makeTranslate('neg-were', 'They we are late'),
      { type: 'micro_translate', text: 'They were late' }
    );
    expect(wereNeg.isCorrect).toBe(false);
  });

  it('keeps diff clean on wrong answers with a contextually valid leading contraction', () => {
    const wrongExpanded = checkDrillAnswer(
      makeTranslate('diff-its-exp', 'It is going to rain.', ['It is going to rain.', "It's going to rain."]),
      { type: 'micro_translate', text: 'its will be rain now' }
    );
    expect(wrongExpanded.isCorrect).toBe(false);
    expect(wrongExpanded.diff).toBeDefined();
    expect(wrongExpanded.diff?.some((t) => t.status === 'extra' && t.text.toLowerCase() === 'its')).toBe(false);
    expect(wrongExpanded.diff?.some((t) => t.status === 'equal' && t.text === 'It')).toBe(true);
    expect(wrongExpanded.diff?.some((t) => t.status === 'equal' && t.text === 'is')).toBe(true);

    const wrongContracted = checkDrillAnswer(
      makeTranslate('diff-its-con', "It's going to rain.", ['She is busy.', "It's going to rain."]),
      { type: 'micro_translate', text: 'its will be rain now' }
    );
    expect(wrongContracted.isCorrect).toBe(false);
    expect(wrongContracted.expectedDisplay).toBe("It's going to rain.");
    expect(wrongContracted.diff?.some((t) => t.status === 'equal' && t.text === "It's")).toBe(true);
    expect(wrongContracted.diff?.some((t) => t.status === 'extra' && t.text.toLowerCase() === 'its')).toBe(false);

    const wrongSingle = buildWordDiff('its will be rain now', 'It is going to rain.');
    expect(wrongSingle.some((t) => t.status === 'equal' && t.text === 'It')).toBe(true);
    expect(wrongSingle.some((t) => t.status === 'equal' && t.text === 'is')).toBe(true);
    expect(wrongSingle.some((t) => t.status === 'extra' && t.text === 'its')).toBe(false);
  });
});
