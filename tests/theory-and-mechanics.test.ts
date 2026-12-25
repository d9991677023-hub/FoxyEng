import { describe, expect, it } from 'vitest';
import { loadAllPacks } from '../src/content/loader';
import { PACK_REGISTRY } from '../src/content/registry';
import { checkDrillAnswer, resolveErrorSpottingSentence } from '../src/core/evaluator/checker';
import {
  FORMULA_GLOSSARY,
  getTheoryExampleAudioKey,
  getTheoryFormAudioKey,
  getTheoryPairAudioKey,
  splitHighlightedSentence,
} from '../src/core/grammar/theory';

describe('theory helpers, curriculum DAG, and exhaustive error_spotting mechanics', () => {
  it('splits highlighted segments accurately with apostrophe, case, and special-char safety', () => {
    const exact = splitHighlightedSentence(
      "She didn't use to drink coffee.",
      "didn't use to"
    );
    expect(exact).toEqual({
      before: 'She ',
      match: "didn't use to",
      after: ' drink coffee.',
    });

    // Typographic apostrophe in sentence matches ASCII apostrophe in highlight
    const curly = splitHighlightedSentence(
      'She didn’t use to drink coffee.',
      "didn't use to"
    );
    expect(curly).toEqual({
      before: 'She ',
      match: 'didn’t use to',
      after: ' drink coffee.',
    });

    // Case-insensitive match preserves original casing from sentence
    const cased = splitHighlightedSentence(
      'Although it rained, we stayed calm.',
      'although it rained'
    );
    expect(cased?.match).toBe('Although it rained');

    // Special regex characters never throw
    const special = splitHighlightedSentence(
      'What (really?) happened + why?',
      '(really?)'
    );
    expect(special?.match).toBe('(really?)');

    // Missing or empty highlight returns null
    expect(splitHighlightedSentence('Hello world', 'missing')).toBeNull();
    expect(splitHighlightedSentence('Hello world', '   ')).toBeNull();
    expect(splitHighlightedSentence('', 'Hello')).toBeNull();
  });

  it('reconstructs every annotatedExample losslessly and keeps all deepTheory audio keys globally unique', async () => {
    expect(FORMULA_GLOSSARY.map((g) => g.symbol)).toEqual(
      expect.arrayContaining(['S', 'V1', 'V2', 'V3', 'V-ing', 'to V1'])
    );
    for (const entry of FORMULA_GLOSSARY) {
      expect(entry.titleRu.length).toBeGreaterThan(3);
      expect(entry.explanationRu.length).toBeGreaterThan(10);
      expect(entry.exampleEn.length).toBeGreaterThan(2);
    }

    const catalog = await loadAllPacks();
    const seenAudioKeys = new Set<string>();
    const safeKeyRe = /^[a-z0-9_-]+$/i;
    let totalAnnotated = 0;

    for (const node of catalog.grammarNodes) {
      const dt = node.deepTheory!;
      dt.formsTable.forEach((_, idx) => {
        const key = getTheoryFormAudioKey(node.id, idx);
        expect(safeKeyRe.test(key), `Unsafe form audioKey: ${key}`).toBe(true);
        expect(seenAudioKeys.has(key), `Duplicate audioKey: ${key}`).toBe(false);
        seenAudioKeys.add(key);
      });

      dt.minimalPairs.forEach((_, idx) => {
        for (const side of ['left', 'right'] as const) {
          const key = getTheoryPairAudioKey(node.id, idx, side);
          expect(safeKeyRe.test(key), `Unsafe pair audioKey: ${key}`).toBe(true);
          expect(seenAudioKeys.has(key), `Duplicate audioKey: ${key}`).toBe(false);
          seenAudioKeys.add(key);
        }
      });

      dt.annotatedExamples.forEach((ex, idx) => {
        totalAnnotated++;
        const parts = splitHighlightedSentence(ex.sentenceEn, ex.highlight);
        expect(parts, `Highlight "${ex.highlight}" failed in ${node.id}`).not.toBeNull();
        expect(`${parts!.before}${parts!.match}${parts!.after}`).toBe(ex.sentenceEn);

        const key = getTheoryExampleAudioKey(node.id, idx);
        expect(safeKeyRe.test(key), `Unsafe example audioKey: ${key}`).toBe(true);
        expect(seenAudioKeys.has(key), `Duplicate audioKey: ${key}`).toBe(false);
        seenAudioKeys.add(key);
      });
    }

    expect(totalAnnotated).toBeGreaterThanOrEqual(95);
    expect(seenAudioKeys.size).toBeGreaterThanOrEqual(285);
  });

  it('guarantees PACK_REGISTRY prerequisites form a valid acyclic DAG', () => {
    const byId = new Map(PACK_REGISTRY.map((p) => [p.packId, p]));
    expect(byId.size).toBe(PACK_REGISTRY.length);

    // Every prerequisite must exist
    for (const entry of PACK_REGISTRY) {
      for (const prereq of entry.prerequisites ?? []) {
        expect(
          byId.has(prereq),
          `Pack "${entry.packId}" references unknown prerequisite "${prereq}"`
        ).toBe(true);
        expect(prereq).not.toBe(entry.packId);
      }
    }

    // Detect any cycle via 3-color DFS
    const state = new Map<string, 'visiting' | 'visited'>();
    const visit = (packId: string) => {
      if (state.get(packId) === 'visiting') {
        throw new Error(`Circular pack prerequisite detected at ${packId}`);
      }
      if (state.get(packId) === 'visited') return;
      state.set(packId, 'visiting');
      const entry = byId.get(packId);
      for (const prereq of entry?.prerequisites ?? []) {
        visit(prereq);
      }
      state.set(packId, 'visited');
    };

    for (const entry of PACK_REGISTRY) {
      expect(() => visit(entry.packId)).not.toThrow();
    }
  });

  it('stress-tests range selection, partial-span soft warnings, and rejection across all 58 error_spotting drills', async () => {
    const catalog = await loadAllPacks();
    const errorDrills = catalog.drills.filter((d) => d.type === 'error_spotting');
    expect(errorDrills.length).toBeGreaterThanOrEqual(58);

    let multiWordCount = 0;

    for (const drill of errorDrills) {
      const start = drill.errorIndex;
      const end = drill.errorEndIndex ?? drill.errorIndex;

      // 1. Exact span + right correction -> clean correct, no softWarning
      const exactRes = checkDrillAnswer(drill, {
        type: 'error_spotting',
        tokenIndex: start,
        tokenEndIndex: end,
        correction: drill.correctCorrection,
      });
      expect(exactRes.isCorrect, `${drill.id}: exact span must pass`).toBe(true);
      expect(exactRes.softWarningRu, `${drill.id}: exact span must not emit softWarning`).toBeUndefined();

      // 2. Every wrong correction fails
      for (const wrongOpt of drill.correctionOptions.filter((o) => o !== drill.correctCorrection)) {
        const wrongRes = checkDrillAnswer(drill, {
          type: 'error_spotting',
          tokenIndex: start,
          tokenEndIndex: end,
          correction: wrongOpt,
        });
        expect(wrongRes.isCorrect, `${drill.id}: wrong correction "${wrongOpt}" must fail`).toBe(false);
      }

      // 3. Out-of-span token fails even with right correction
      const outIndex = start > 0 ? 0 : end + 1;
      if (outIndex < drill.tokens.length) {
        const outRes = checkDrillAnswer(drill, {
          type: 'error_spotting',
          tokenIndex: outIndex,
          correction: drill.correctCorrection,
        });
        expect(outRes.isCorrect, `${drill.id}: out-of-span token ${outIndex} must fail`).toBe(false);
      }

      // 4. Multi-word error_spotting: partial inside span passes with softWarning, overly wide span fails
      if (end > start) {
        multiWordCount++;
        for (let idx = start; idx <= end; idx++) {
          const partialRes = checkDrillAnswer(drill, {
            type: 'error_spotting',
            tokenIndex: idx,
            correction: drill.correctCorrection,
          });
          expect(partialRes.isCorrect, `${drill.id}: partial tap at ${idx} must be accepted`).toBe(true);
          expect(
            partialRes.softWarningRu && partialRes.softWarningRu.length > 0,
            `${drill.id}: partial tap at ${idx} must emit softWarningRu`
          ).toBe(true);
        }

        const wideStart = start > 0 ? start - 1 : start;
        const wideEnd = start > 0 ? end : Math.min(drill.tokens.length - 1, end + 1);
        if (wideStart < start || wideEnd > end) {
          const wideRes = checkDrillAnswer(drill, {
            type: 'error_spotting',
            tokenIndex: wideStart,
            tokenEndIndex: wideEnd,
            correction: drill.correctCorrection,
          });
          expect(wideRes.isCorrect, `${drill.id}: overly wide span must fail`).toBe(false);
        }
      }

      // 5. Resolved sentence is clean English
      const resolved = resolveErrorSpottingSentence(drill);
      expect(resolved.length).toBeGreaterThan(5);
      expect(resolved.includes('  ')).toBe(false);
    }

    expect(multiWordCount).toBeGreaterThanOrEqual(10);
  });
});
