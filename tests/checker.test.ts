import { beforeAll, describe, expect, it } from 'vitest';
import { loadPacks } from '../src/content/loader';
import type { DrillTemplate } from '../src/content/schemas';
import {
  buildWordDiff,
  checkDrillAnswer,
  resolveErrorSpottingSentence,
} from '../src/core/evaluator/checker';

let coreDrills: DrillTemplate[] = [];

beforeAll(async () => {
  const catalog = await loadPacks(['core-tenses-a2']);
  coreDrills = catalog.drills;
});

function getDrillByType<T extends DrillTemplate['type']>(
  type: T
): Extract<DrillTemplate, { type: T }> {
  const drill = coreDrills.find(
    (d): d is Extract<DrillTemplate, { type: T }> => d.type === type
  );
  if (!drill) {
    throw new Error(`Drill of type "${type}" not found in catalog`);
  }
  return drill;
}

describe('checker for all 5 drill types', () => {
  it('checks contrast_cloze correctly and returns option explanation', () => {
    const drill = getDrillByType('contrast_cloze');
    const correctOpt = drill.options.find((o) => o.isCorrect);
    const wrongOpt = drill.options.find((o) => !o.isCorrect);
    expect(correctOpt && wrongOpt).toBeTruthy();

    const ok = checkDrillAnswer(drill, { type: 'contrast_cloze', optionId: correctOpt!.id });
    expect(ok.isCorrect).toBe(true);
    expect(ok.selectedOptionExplanationRu).toBe(correctOpt!.explanationRu);

    const fail = checkDrillAnswer(drill, { type: 'contrast_cloze', optionId: wrongOpt!.id });
    expect(fail.isCorrect).toBe(false);
    expect(fail.selectedOptionExplanationRu).toBe(wrongOpt!.explanationRu);
  });

  it('checks morph_drill accepting contractions and generating diff on error', () => {
    const drill = getDrillByType('morph_drill');

    const okExpanded = checkDrillAnswer(drill, {
      type: 'morph_drill',
      text: 'they did not buy a new laptop yesterday',
    });
    expect(okExpanded.isCorrect).toBe(true);
    expect(okExpanded.diff).toBeUndefined();

    const okCurly = checkDrillAnswer(drill, {
      type: 'morph_drill',
      text: 'They didn’t buy a new laptop yesterday!',
    });
    expect(okCurly.isCorrect).toBe(true);

    const okNoApostrophe = checkDrillAnswer(drill, {
      type: 'morph_drill',
      text: 'They didnt buy a new laptop yesterday',
    });
    expect(okNoApostrophe.isCorrect).toBe(true);
    expect(okNoApostrophe.diff).toBeUndefined();
    expect(okNoApostrophe.softWarningRu).toContain("didn't");

    for (const variant of [
      'They didn\u2018t buy a new laptop yesterday',
      'They didn\u2019t buy a new laptop yesterday',
      'They didn`t buy a new laptop yesterday',
      'They didn\u02BCt buy a new laptop yesterday',
    ]) {
      const res = checkDrillAnswer(drill, { type: 'morph_drill', text: variant });
      expect(res.isCorrect).toBe(true);
      expect(res.diff).toBeUndefined();
    }

    const fail = checkDrillAnswer(drill, {
      type: 'morph_drill',
      text: "They didn't bought a new laptop yesterday",
    });
    expect(fail.isCorrect).toBe(false);
    expect(fail.diff).toBeDefined();
    expect(fail.diff?.some((t) => t.status === 'extra' && t.text === 'bought')).toBe(true);
    expect(fail.diff?.some((t) => t.status === 'missing' && t.text === 'buy')).toBe(true);
  });

  it('checks tile_builder sequence and emits diff on wrong order', () => {
    const drill = getDrillByType('tile_builder');

    const ok = checkDrillAnswer(drill, {
      type: 'tile_builder',
      tokens: drill.correctSequence,
    });
    expect(ok.isCorrect).toBe(true);

    const fail = checkDrillAnswer(drill, {
      type: 'tile_builder',
      tokens: [...drill.correctSequence].reverse(),
    });
    expect(fail.isCorrect).toBe(false);
    expect(fail.diff?.length).toBeGreaterThan(0);
  });

  it('checks error_spotting for both multi-word constructions and single-word errors', () => {
    const multiDrill = coreDrills.find(
      (d): d is Extract<DrillTemplate, { type: 'error_spotting' }> =>
        d.type === 'error_spotting' && d.errorEndIndex !== undefined
    );
    expect(multiDrill).toBeDefined();

    // Exact multi-word span (e.g. "have gone" -> "went")
    const exactOk = checkDrillAnswer(multiDrill!, {
      type: 'error_spotting',
      tokenIndex: multiDrill!.errorIndex,
      tokenEndIndex: multiDrill!.errorEndIndex,
      correction: multiDrill!.correctCorrection,
    });
    expect(exactOk.isCorrect).toBe(true);
    expect(exactOk.softWarningRu).toBeUndefined();
    expect(exactOk.expectedDisplay).toBe('have gone → went');
    expect(resolveErrorSpottingSentence(multiDrill!)).toBe('We went to Berlin last year.');

    // Clicking one word inside the multi-word construction ("gone") + right correction -> accepted with softWarningRu
    const partialOk = checkDrillAnswer(multiDrill!, {
      type: 'error_spotting',
      tokenIndex: multiDrill!.errorEndIndex!,
      correction: multiDrill!.correctCorrection,
    });
    expect(partialOk.isCorrect).toBe(true);
    expect(partialOk.softWarningRu).toContain('have gone');

    // Selecting outside the span or too wide a span fails
    const outOfSpan = checkDrillAnswer(multiDrill!, {
      type: 'error_spotting',
      tokenIndex: multiDrill!.errorEndIndex! + 1,
      correction: multiDrill!.correctCorrection,
    });
    expect(outOfSpan.isCorrect).toBe(false);

    const tooWide = checkDrillAnswer(multiDrill!, {
      type: 'error_spotting',
      tokenIndex: 0,
      tokenEndIndex: multiDrill!.errorEndIndex,
      correction: multiDrill!.correctCorrection,
    });
    expect(tooWide.isCorrect).toBe(false);

    const wrongChoice =
      multiDrill!.correctionOptions.find((o) => o !== multiDrill!.correctCorrection) ?? 'wrong';
    const wrongCorrection = checkDrillAnswer(multiDrill!, {
      type: 'error_spotting',
      tokenIndex: multiDrill!.errorIndex,
      tokenEndIndex: multiDrill!.errorEndIndex,
      correction: wrongChoice,
    });
    expect(wrongCorrection.isCorrect).toBe(false);
    if (multiDrill!.correctionExplanations?.[wrongChoice]) {
      expect(wrongCorrection.feedbackRu).toContain(multiDrill!.correctionExplanations[wrongChoice]);
    }

    // Single-word error_spotting still requires exact token index
    const singleDrill = coreDrills.find(
      (d): d is Extract<DrillTemplate, { type: 'error_spotting' }> =>
        d.type === 'error_spotting' && d.errorEndIndex === undefined
    );
    expect(singleDrill).toBeDefined();
    expect(
      checkDrillAnswer(singleDrill!, {
        type: 'error_spotting',
        tokenIndex: singleDrill!.errorIndex,
        correction: singleDrill!.correctCorrection,
      }).isCorrect
    ).toBe(true);
    expect(
      checkDrillAnswer(singleDrill!, {
        type: 'error_spotting',
        tokenIndex: (singleDrill!.errorIndex + 1) % singleDrill!.tokens.length,
        correction: singleDrill!.correctCorrection,
      }).isCorrect
    ).toBe(false);
  });

  it('checks micro_translate accepting multiple valid translations and contractions', () => {
    const drill = getDrillByType('micro_translate');

    const ok = checkDrillAnswer(drill, {
      type: 'micro_translate',
      text: "I’ve already written this email",
    });
    expect(ok.isCorrect).toBe(true);

    const okAlt = checkDrillAnswer(drill, {
      type: 'micro_translate',
      text: 'I have already written this letter.',
    });
    expect(okAlt.isCorrect).toBe(true);

    const fail = checkDrillAnswer(drill, {
      type: 'micro_translate',
      text: 'I already wrote this email',
    });
    expect(fail.isCorrect).toBe(false);
    expect(fail.diff?.some((t) => t.status === 'missing')).toBe(true);
  });

  it('throws on mismatched drill and answer type', () => {
    const drill = getDrillByType('contrast_cloze');
    expect(() =>
      checkDrillAnswer(drill, { type: 'micro_translate', text: 'hello' })
    ).toThrow(/Несоответствие типа/);
  });

  it('builds word-level diff with equal, extra, and missing markers', () => {
    const diff = buildWordDiff('he do not work', 'he does not work');
    expect(diff).toEqual([
      { text: 'he', status: 'equal' },
      { text: 'do', status: 'extra' },
      { text: 'does', status: 'missing' },
      { text: 'not', status: 'equal' },
      { text: 'work', status: 'equal' },
    ]);
  });
});
