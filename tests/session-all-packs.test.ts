import { describe, expect, it } from 'vitest';
import { loadAllPacks, loadPackById } from '../src/content/loader';
import { buildVocabularyExport } from '../src/core/export/vocabularyExport';
import { createNewStoredCard, reviewStoredCard } from '../src/core/fsrs/scheduler';
import {
  buildDailySession,
  buildMistakesSession,
  enqueueRetryItem,
  selectSessionDialogue,
} from '../src/core/session/builder';
import {
  buildVerbTrainingSession,
  checkVerbContextAnswer,
  collectIrregularVerbs,
} from '../src/core/verbs/trainer';

describe('10-pack E2E session, dialogue rotation, 80-verb trainer, and export integration', () => {
  it('builds valid non-duplicate daily sessions for quick, standard, and deep across all 10 packs', async () => {
    const catalog = await loadAllPacks();
    const cards = catalog.grammarNodes.map((g) => createNewStoredCard('grammar', g.id));

    for (const sessionLength of ['quick', 'standard', 'deep'] as const) {
      const session = buildDailySession({
        grammarNodes: catalog.grammarNodes,
        drills: catalog.drills,
        dialogues: catalog.dialogues,
        cards,
        sessionLength,
      });

      expect(session.items.length).toBeGreaterThanOrEqual(6);
      expect(session.dialogueCount).toBe(1);
      expect(session.items[session.items.length - 1]?.stage).toBe('dialogue');

      // Zero duplicate drill IDs inside one session
      const drillIds = session.items
        .filter((i): i is Extract<typeof i, { stage: 'warmup' | 'drill' | 'retry' }> =>
          i.stage === 'warmup' || i.stage === 'drill' || i.stage === 'retry'
        )
        .map((i) => i.drill.id);
      expect(new Set(drillIds).size).toBe(drillIds.length);

      // Enqueueing a retry always keeps dialogue at the very end
      const firstDrill = session.items.find((i) => i.stage === 'drill');
      expect(firstDrill?.stage).toBe('drill');
      if (firstDrill && firstDrill.stage === 'drill') {
        const updated = enqueueRetryItem(session.items, firstDrill.drill, 0);
        expect(updated[updated.length - 1]?.stage).toBe('dialogue');
        expect(updated[updated.length - 2]?.stage).toBe('retry');
      }
    }
  });

  it('guarantees every single one of the 19 grammar nodes launches a balanced topic practice session', async () => {
    const catalog = await loadAllPacks();
    expect(catalog.grammarNodes.length).toBe(19);

    for (const node of catalog.grammarNodes) {
      const topicDrills = catalog.drills.filter((d) => d.grammarNodeId === node.id);
      expect(topicDrills.length, `Node ${node.id} should have >=15 drills`).toBeGreaterThanOrEqual(15);

      const drillTypes = new Set(topicDrills.map((d) => d.type));
      expect(drillTypes.size, `Node ${node.id} should cover all 5 drill types`).toBe(5);

      const session = buildMistakesSession(
        topicDrills.map((d) => d.id),
        catalog.packs,
        { limit: 12 }
      );
      expect(session.items.length).toBe(12);
    }
  });

  it('rotates through all 3 dialogues in core-tenses-a2 before repeating any multi-node dialogue', async () => {
    const core = await loadPackById('core-tenses-a2');
    expect(core.dialogues.length).toBe(3);

    const activeNodeIds = new Set(core.grammarNodes.map((n) => n.id));
    const lastSeen: Record<string, string> = {};
    const visited: string[] = [];

    for (let day = 1; day <= 3; day++) {
      const picked = selectSessionDialogue(core.dialogues, activeNodeIds, lastSeen);
      expect(picked).not.toBeNull();
      visited.push(picked!.id);
      lastSeen[picked!.id] = `2026-12-2${day}T10:00:00.000Z`;
    }

    expect(new Set(visited).size).toBe(3);
  });

  it('supports all 80 irregular verbs across all patterns and context-mode prompts', async () => {
    const catalog = await loadAllPacks();
    const verbs = collectIrregularVerbs(catalog.packs);
    expect(verbs.length).toBeGreaterThanOrEqual(80);

    for (const pattern of ['AAA', 'ABB', 'ABC', 'IAU'] as const) {
      const count = verbs.filter((v) => v.pattern === pattern).length;
      expect(count, `Pattern ${pattern} should have verbs`).toBeGreaterThanOrEqual(4);
    }

    const verbsPack = await loadPackById('irregular-verbs-core');
    const coreVerbs = collectIrregularVerbs([verbsPack]);
    expect(coreVerbs.length).toBe(80);

    const contextSession = buildVerbTrainingSession({
      verbs: coreVerbs,
      cards: [],
      mode: 'context',
      pattern: 'ALL',
      limit: 80,
    });
    expect(contextSession.length).toBe(80);

    for (const prompt of contextSession) {
      expect(prompt.gapSentence?.includes('___'), `Verb ${prompt.verb.v1} missing ___`).toBe(true);
      expect(prompt.expectedForm, `Verb ${prompt.verb.v1} missing expectedForm`).toBeDefined();
      expect(checkVerbContextAnswer(prompt, prompt.expectedForm!).isCorrect).toBe(true);
    }
  });

  it('exports all 10 packs to Anki TSV and CSV while preserving FSRS progress across lexeme aliases', async () => {
    const catalog = await loadAllPacks();
    const now = new Date('2026-12-25T12:00:00.000Z');

    // "go" in core-tenses-a2 shares lemma with "irv-go" in irregular-verbs-core
    const goCard = reviewStoredCard(createNewStoredCard('lexeme', 'go', now), 'good', now).card;
    const stealCard = reviewStoredCard(createNewStoredCard('lexeme', 'irv-steal', now), 'hard', now).card;

    const studiedAnki = buildVocabularyExport(catalog.packs, [goCard, stealCard], {
      format: 'anki_tsv',
      filter: 'studied',
      includeAudioTags: true,
      now,
    });
    expect(studiedAnki.rowCount).toBe(2);
    expect(studiedAnki.content).toContain('#separator:tab');
    expect(studiedAnki.content).toContain('<b>go</b>');
    expect(studiedAnki.content).toContain('<b>steal</b>');

    const irregularCsv = buildVocabularyExport(catalog.packs, [goCard, stealCard], {
      format: 'csv',
      filter: 'irregular_verbs',
      now,
    });
    expect(irregularCsv.rowCount).toBeGreaterThanOrEqual(80);

    const allWithGrammar = buildVocabularyExport(catalog.packs, [goCard, stealCard], {
      format: 'csv',
      filter: 'all',
      includeGrammarCards: true,
      now,
    });
    const allOnlyLexemes = buildVocabularyExport(catalog.packs, [goCard, stealCard], {
      format: 'csv',
      filter: 'all',
      includeGrammarCards: false,
      now,
    });
    expect(allWithGrammar.rowCount - allOnlyLexemes.rowCount).toBe(19);
  });
});
