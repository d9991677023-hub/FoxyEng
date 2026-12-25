import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearContentCache,
  loadAllPacks,
  loadPackById,
  validateContentPack,
  validatePackCollection,
} from '../src/content/loader';
import { PACK_REGISTRY } from '../src/content/registry';
import type { ContentPack, DrillType } from '../src/content/schemas';
import {
  checkDialogueGap,
  checkDrillAnswer,
  resolveErrorSpottingSentence,
} from '../src/core/evaluator/checker';
import { splitHighlightedSentence } from '../src/core/grammar/theory';
import { WRITING_PROMPTS } from '../src/core/writing/prompts';

const PACKS_DIR = resolve(process.cwd(), 'src/content/packs');
const ALL_DRILL_TYPES: readonly DrillType[] = [
  'contrast_cloze',
  'morph_drill',
  'tile_builder',
  'error_spotting',
  'micro_translate',
];

function readAllPacksFromDisk(): Array<{ file: string; raw: unknown }> {
  const files = readdirSync(PACKS_DIR)
    .filter((name) => name.endsWith('.json'))
    .sort();
  return files.map((file) => ({
    file,
    raw: JSON.parse(readFileSync(resolve(PACKS_DIR, file), 'utf8')) as unknown,
  }));
}

describe('content packs validation & global ID uniqueness', () => {
  beforeEach(() => {
    clearContentCache();
  });

  it('automatically discovers and validates all 10 JSON packs including dialogues and global ID uniqueness', () => {
    const entries = readAllPacksFromDisk();
    expect(entries.length).toBeGreaterThanOrEqual(10);

    const validatedPacks: ContentPack[] = entries.map(({ raw }) => validateContentPack(raw));
    expect(() => validatePackCollection(validatedPacks)).not.toThrow();

    for (const pack of validatedPacks) {
      const grammarIds = new Set(pack.grammarNodes.map((n) => n.id));
      const lexemeIds = new Set(pack.lexemes.map((l) => l.id));

      for (const node of pack.grammarNodes) {
        expect(node.formula.trim().length).toBeGreaterThan(0);
        expect(node.markers.length).toBeGreaterThan(0);
        expect(node.ruTrap.trim().length).toBeGreaterThan(0);
      }

      for (const drill of pack.drills) {
        expect(grammarIds.has(drill.grammarNodeId)).toBe(true);
        for (const lexId of drill.lexemeIds) {
          expect(lexemeIds.has(lexId)).toBe(true);
        }
        if (drill.type === 'contrast_cloze') {
          for (const opt of drill.options) {
            expect(
              /^Верно!/i.test(opt.explanationRu),
              `Option explanation in ${drill.id} should not start with "Верно!"`
            ).toBe(false);
          }
        }
      }

      for (const dlg of pack.dialogues) {
        for (const gId of dlg.grammarNodeIds) {
          expect(grammarIds.has(gId)).toBe(true);
        }
        for (const lId of dlg.lexemeIds) {
          expect(lexemeIds.has(lId)).toBe(true);
        }
      }
    }
  });

  it('meets expanded Wave 1 volume requirements for all 6 core packs', async () => {
    const core = await loadPackById('core-tenses-a2');
    expect(core.lexemes.length).toBeGreaterThanOrEqual(20);
    expect(core.drills.length).toBeGreaterThanOrEqual(32);
    expect(core.dialogues.length).toBeGreaterThanOrEqual(3);

    const future = await loadPackById('future-forms-a2-b1');
    expect(future.grammarNodes.map((n) => n.id)).toContain('gram_future_will_vs_going_to');
    expect(future.grammarNodes.map((n) => n.id)).toContain(
      'gram_future_arrangements_pc_vs_going_to'
    );
    expect(future.lexemes.length).toBeGreaterThanOrEqual(18);
    expect(future.drills.length).toBeGreaterThanOrEqual(30);
    expect(future.dialogues.length).toBeGreaterThanOrEqual(3);

    const b1 = await loadPackById('b1-conditionals-passive');
    expect(b1.level).toBe('B1');
    expect(b1.lexemes.length).toBeGreaterThanOrEqual(18);
    expect(b1.drills.length).toBeGreaterThanOrEqual(30);
    expect(b1.dialogues.length).toBeGreaterThanOrEqual(3);

    const b1Modals = await loadPackById('b1-modals-articles');
    expect(b1Modals.level).toBe('B1');
    expect(b1Modals.lexemes.length).toBeGreaterThanOrEqual(18);
    expect(b1Modals.drills.length).toBeGreaterThanOrEqual(30);
    expect(b1Modals.dialogues.length).toBeGreaterThanOrEqual(3);

    const b2Perfect = await loadPackById('b2-perfect-reported');
    expect(b2Perfect.level).toBe('B2');
    expect(b2Perfect.lexemes.length).toBeGreaterThanOrEqual(18);
    expect(b2Perfect.drills.length).toBeGreaterThanOrEqual(30);
    expect(b2Perfect.dialogues.length).toBeGreaterThanOrEqual(3);

    const verbsPack = await loadPackById('irregular-verbs-core');
    expect(verbsPack.lexemes.length).toBeGreaterThanOrEqual(80);
    expect(verbsPack.drills.length).toBeGreaterThanOrEqual(20);
    expect(verbsPack.dialogues.length).toBeGreaterThanOrEqual(2);
    for (const type of ALL_DRILL_TYPES) {
      expect(verbsPack.drills.filter((d) => d.type === type).length).toBeGreaterThanOrEqual(4);
    }
  });

  it('meets Wave 2 volume & balance requirements for the 4 new A2-B2 packs and full writing bank', async () => {
    const wave2Packs = [
      { id: 'past-narrative-a2-b1', level: 'A2-B1' },
      { id: 'b1-gerund-infinitive-prepositions', level: 'B1' },
      { id: 'b1-b2-relative-linking', level: 'B1-B2' },
      { id: 'b2-hypotheticals-wishes', level: 'B2' },
    ] as const;

    for (const spec of wave2Packs) {
      const pack = await loadPackById(spec.id);
      expect(pack.level).toBe(spec.level);
      expect(pack.grammarNodes.length).toBe(2);
      expect(pack.lexemes.length).toBeGreaterThanOrEqual(16);
      expect(pack.drills.length).toBeGreaterThanOrEqual(30);
      expect(pack.dialogues.length).toBeGreaterThanOrEqual(2);

      for (const type of ALL_DRILL_TYPES) {
        expect(
          pack.drills.filter((d) => d.type === type).length,
          `Pack ${spec.id} should have >=6 drills of type ${type}`
        ).toBeGreaterThanOrEqual(6);
      }

      for (const node of pack.grammarNodes) {
        expect(
          pack.drills.filter((d) => d.grammarNodeId === node.id).length,
          `GrammarNode ${node.id} should have >=15 drills`
        ).toBeGreaterThanOrEqual(15);
      }
    }

    const catalog = await loadAllPacks();
    const seenPromptIds = new Set<string>();
    const promptsPerNode = new Map<string, number>();

    for (const prompt of WRITING_PROMPTS) {
      expect(seenPromptIds.has(prompt.id), `Duplicate writing prompt id: ${prompt.id}`).toBe(false);
      seenPromptIds.add(prompt.id);
      expect(
        catalog.grammarById.has(prompt.grammarNodeId),
        `Writing prompt ${prompt.id} references missing grammarNodeId ${prompt.grammarNodeId}`
      ).toBe(true);
      promptsPerNode.set(
        prompt.grammarNodeId,
        (promptsPerNode.get(prompt.grammarNodeId) ?? 0) + 1
      );
    }

    expect(WRITING_PROMPTS.length).toBeGreaterThanOrEqual(38);
    for (const node of catalog.grammarNodes) {
      expect(
        promptsPerNode.get(node.id) ?? 0,
        `GrammarNode ${node.id} should have >=2 writing prompts`
      ).toBeGreaterThanOrEqual(2);
    }
  });

  it('enforces Wave 3 mechanical quality gates across every drill, dialogue, and irregular verb', async () => {
    const catalog = await loadAllPacks();

    // 1. Every drill self-validates against the real evaluator & has no spoiler tokens
    for (const drill of catalog.drills) {
      switch (drill.type) {
        case 'contrast_cloze': {
          const correct = drill.options.find((o) => o.isCorrect);
          expect(correct, `Missing correct option in ${drill.id}`).toBeDefined();
          expect(
            checkDrillAnswer(drill, { type: 'contrast_cloze', optionId: correct!.id }).isCorrect,
            `contrast_cloze ${drill.id} canonical option failed evaluator`
          ).toBe(true);
          break;
        }
        case 'morph_drill': {
          for (const ans of [drill.canonicalAnswer, ...drill.acceptedAnswers]) {
            expect(
              checkDrillAnswer(drill, { type: 'morph_drill', text: ans }).isCorrect,
              `morph_drill ${drill.id} answer "${ans}" failed evaluator`
            ).toBe(true);
          }
          break;
        }
        case 'micro_translate': {
          for (const ans of [drill.canonicalAnswer, ...drill.acceptedAnswers]) {
            expect(
              checkDrillAnswer(drill, { type: 'micro_translate', text: ans }).isCorrect,
              `micro_translate ${drill.id} answer "${ans}" failed evaluator`
            ).toBe(true);
          }
          break;
        }
        case 'tile_builder': {
          expect(
            checkDrillAnswer(drill, { type: 'tile_builder', tokens: drill.correctSequence })
              .isCorrect,
            `tile_builder ${drill.id} failed evaluator`
          ).toBe(true);
          break;
        }
        case 'error_spotting': {
          // No multi-word visual spoilers in tokens array
          for (const token of drill.tokens) {
            expect(
              /\s/.test(token),
              `error_spotting ${drill.id} has multi-word spoiler token "${token}"`
            ).toBe(false);
          }
          const resolved = resolveErrorSpottingSentence(drill);
          expect(resolved.trim().length, `Empty resolved sentence in ${drill.id}`).toBeGreaterThan(
            0
          );
          expect(resolved.includes('  '), `Double space in resolved sentence for ${drill.id}`).toBe(
            false
          );
          const check = checkDrillAnswer(drill, {
            type: 'error_spotting',
            tokenIndex: drill.errorIndex,
            tokenEndIndex: drill.errorEndIndex,
            correction: drill.correctCorrection,
          });
          expect(check.isCorrect, `error_spotting ${drill.id} failed evaluator`).toBe(true);
          if (drill.correctionExplanations) {
            for (const opt of drill.correctionOptions) {
              const exp = drill.correctionExplanations[opt];
              if (opt !== drill.correctCorrection) {
                expect(
                  Boolean(exp && exp.trim().length > 0),
                  `error_spotting ${drill.id} missing explanation for wrong option "${opt}"`
                ).toBe(true);
              }
              if (exp) {
                expect(
                  /^Верно!/i.test(exp),
                  `error_spotting ${drill.id} explanation for "${opt}" should not start with "Верно!"`
                ).toBe(false);
              }
            }
          }
          break;
        }
      }
    }

    // 2. Every dialogue has no stray ___ on non-gap turns and all gap answers pass checkDialogueGap
    for (const dlg of catalog.dialogues) {
      for (const turn of dlg.turns) {
        if (!turn.gap) {
          expect(
            turn.textEn.includes('___'),
            `Dialogue ${dlg.id} turn ${turn.id} has stray "___" without gap definition`
          ).toBe(false);
        } else if (turn.gap.mode === 'choice') {
          const okOpt = turn.gap.options.find((o) => o.isCorrect);
          expect(okOpt).toBeDefined();
          expect(
            checkDialogueGap(turn.gap, { mode: 'choice', optionId: okOpt!.id }).isCorrect,
            `Dialogue ${dlg.id} turn ${turn.id} choice gap failed evaluator`
          ).toBe(true);
        } else {
          for (const ans of [turn.gap.canonicalAnswer, ...turn.gap.acceptedAnswers]) {
            expect(
              checkDialogueGap(turn.gap, { mode: 'input', text: ans }).isCorrect,
              `Dialogue ${dlg.id} turn ${turn.id} input answer "${ans}" failed evaluator`
            ).toBe(true);
          }
        }
      }
    }

    // 3. Every irregular verb in irregular-verbs-core has rich metadata + V2 & V3 context examples
    const verbsPack = await loadPackById('irregular-verbs-core');
    for (const verb of verbsPack.lexemes) {
      expect(verb.verbPattern, `Verb ${verb.id} missing verbPattern`).toBeDefined();
      expect(verb.ipa, `Verb ${verb.id} missing ipa`).toBeDefined();
      expect(verb.forms?.past, `Verb ${verb.id} missing V2`).toBeDefined();
      expect(verb.forms?.pastParticiple, `Verb ${verb.id} missing V3`).toBeDefined();
      expect(verb.collocations?.length ?? 0, `Verb ${verb.id} needs collocations`).toBeGreaterThanOrEqual(2);
      const examples = verb.contextExamples ?? [];
      expect(examples.length, `Verb ${verb.id} needs V2 & V3 contextExamples`).toBeGreaterThanOrEqual(2);
      expect(examples.some((e) => e.tense === 'v2'), `Verb ${verb.id} missing v2 context example`).toBe(true);
      expect(examples.some((e) => e.tense === 'v3'), `Verb ${verb.id} missing v3 context example`).toBe(true);
      for (const ex of examples) {
        expect(ex.gapSentence?.includes('___'), `Verb ${verb.id} gapSentence missing ___`).toBe(true);
        expect(ex.expectedForm, `Verb ${verb.id} contextExample missing expectedForm`).toBeDefined();
      }
    }

    // 4. Every grammar node across all 10 packs has rich deepTheory with valid highlights
    expect(catalog.grammarNodes.length).toBeGreaterThanOrEqual(19);
    for (const node of catalog.grammarNodes) {
      expect(node.deepTheory, `GrammarNode ${node.id} missing deepTheory`).toBeDefined();
      const dt = node.deepTheory!;
      expect(dt.intuitionRu.trim().length, `Short intuitionRu in ${node.id}`).toBeGreaterThanOrEqual(60);
      expect(dt.formsTable.length, `formsTable too small in ${node.id}`).toBeGreaterThanOrEqual(4);
      expect(dt.minimalPairs.length, `minimalPairs too small in ${node.id}`).toBeGreaterThanOrEqual(3);
      expect(dt.annotatedExamples.length, `annotatedExamples too small in ${node.id}`).toBeGreaterThanOrEqual(5);
      for (const ex of dt.annotatedExamples) {
        expect(
          splitHighlightedSentence(ex.sentenceEn, ex.highlight),
          `Highlight "${ex.highlight}" not found inside "${ex.sentenceEn}" (${node.id})`
        ).not.toBeNull();
      }
    }
  });

  it('keeps PACK_REGISTRY synchronized with all JSON files on disk and caches loads', async () => {
    const diskIds = readAllPacksFromDisk()
      .map(({ raw }) => validateContentPack(raw).id)
      .sort();
    const registryIds = PACK_REGISTRY.map((p) => p.packId).sort();
    expect(registryIds).toEqual(diskIds);

    const first = await loadPackById('b1-conditionals-passive');
    const second = await loadPackById('b1-conditionals-passive');
    expect(second).toBe(first);

    const catalog = await loadAllPacks();
    expect(catalog.packs.length).toBe(diskIds.length);
  });

  it('detects global ID collisions across packs including dialogues', async () => {
    const core = await loadPackById('core-tenses-a2');
    const future = structuredClone(await loadPackById('future-forms-a2-b1'));
    if (future.dialogues[0] && core.dialogues[0]) {
      future.dialogues[0].id = core.dialogues[0].id;
    }
    expect(() => validatePackCollection([core, future])).toThrow(/Коллизия dialogue\.id/);
  });

  it('fails when a drill or dialogue references a missing grammarNodeId or lexemeId', () => {
    const rawPack = structuredClone(readAllPacksFromDisk()[0]?.raw) as {
      drills: Array<{ grammarNodeId: string }>;
      dialogues: Array<{ lexemeIds: string[] }>;
    };
    const first = rawPack.drills[0];
    if (first) {
      first.grammarNodeId = 'non-existent-node';
    }
    expect(() => validateContentPack(rawPack)).toThrow(/grammarNodeId/);

    const rawPack2 = structuredClone(readAllPacksFromDisk()[0]?.raw) as {
      dialogues: Array<{ lexemeIds: string[] }>;
    };
    const dlg = rawPack2.dialogues[0];
    if (dlg) {
      dlg.lexemeIds = ['missing-lexeme'];
    }
    expect(() => validateContentPack(rawPack2)).toThrow(/lexemeId/);
  });
});
