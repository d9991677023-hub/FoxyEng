import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadAllPacks } from '../src/content/loader';
import { db, recordVerbAttempt } from '../src/core/db/database';
import {
  buildVerbTrainingSession,
  checkVerbContextAnswer,
  checkVerbFormsAnswer,
  collectIrregularVerbs,
  enqueueVerbRetry,
  filterVerbsByPattern,
} from '../src/core/verbs/trainer';

async function clearDb() {
  await db.transaction('rw', db.cards, db.reviewLogs, db.dailyStats, async () => {
    await db.cards.clear();
    await db.reviewLogs.clear();
    await db.dailyStats.clear();
  });
}

describe('irregular verbs trainer & FSRS updates', () => {
  beforeEach(async () => {
    await clearDb();
  });

  it('collects deduplicated irregular verbs across packs and filters by all 4 patterns', async () => {
    const catalog = await loadAllPacks();
    const verbs = collectIrregularVerbs(catalog.packs);
    expect(verbs.length).toBeGreaterThanOrEqual(40);

    // No duplicate lemmas after merging core-tenses-a2 + b1 + irregular-verbs-core
    const lemmas = new Set(verbs.map((v) => v.v1.toLowerCase()));
    expect(lemmas.size).toBe(verbs.length);

    expect(filterVerbsByPattern(verbs, 'AAA').length).toBeGreaterThanOrEqual(6);
    expect(filterVerbsByPattern(verbs, 'ABB').length).toBeGreaterThanOrEqual(12);
    expect(filterVerbsByPattern(verbs, 'ABC').length).toBeGreaterThanOrEqual(12);
    expect(filterVerbsByPattern(verbs, 'IAU').length).toBeGreaterThanOrEqual(6);
  });

  it('accepts dual valid forms (got/gotten, learned/learnt) and checks context gaps', async () => {
    const catalog = await loadAllPacks();
    const verbs = collectIrregularVerbs(catalog.packs);

    const getVerb = verbs.find((v) => v.v1 === 'get')!;
    expect(checkVerbFormsAnswer(getVerb, 'got', 'got').isCorrect).toBe(true);
    expect(checkVerbFormsAnswer(getVerb, 'got', 'gotten').isCorrect).toBe(true);
    expect(checkVerbFormsAnswer(getVerb, 'getted', 'gotten').v2Correct).toBe(false);

    const learnVerb = verbs.find((v) => v.v1 === 'learn')!;
    expect(checkVerbFormsAnswer(learnVerb, 'learnt', 'learnt').isCorrect).toBe(true);
    expect(checkVerbFormsAnswer(learnVerb, 'learned', 'learned').isCorrect).toBe(true);

    const contextSession = buildVerbTrainingSession({
      verbs: [getVerb],
      cards: [],
      mode: 'context',
      limit: 1,
    });
    expect(checkVerbContextAnswer(contextSession[0]!, 'got').isCorrect).toBe(true);
    expect(checkVerbContextAnswer(contextSession[0]!, 'get').isCorrect).toBe(false);
  });

  it('enqueues failed verbs at tail and updates lexeme cards in ts-fsrs via Dexie', async () => {
    const catalog = await loadAllPacks();
    const verbs = collectIrregularVerbs(catalog.packs);
    const session = buildVerbTrainingSession({
      verbs,
      cards: [],
      mode: 'forms',
      pattern: 'IAU',
      limit: 4,
    });

    expect(session.length).toBe(4);
    const first = session[0]!;
    const retried = enqueueVerbRetry(session, first, 1);
    expect(retried.length).toBe(5);
    expect(retried[4]?.isRetry).toBe(true);
    expect(retried[4]?.verb.v1).toBe(first.verb.v1);

    const cardAfterFail = await recordVerbAttempt({
      lexemeId: first.verb.lexeme.id,
      isCorrect: false,
      mode: 'forms',
      isRetry: false,
      now: new Date('2026-12-25T09:00:00.000Z'),
    });
    expect(cardAfterFail.entityType).toBe('lexeme');
    expect(cardAfterFail.reps).toBe(1);
    expect(cardAfterFail.lapses).toBe(0);

    const cardAfterRetry = await recordVerbAttempt({
      lexemeId: first.verb.lexeme.id,
      isCorrect: true,
      mode: 'forms',
      isRetry: true,
      now: new Date('2026-12-25T09:05:00.000Z'),
    });
    expect(cardAfterRetry.reps).toBe(2);
    expect((await db.reviewLogs.toArray()).length).toBe(2);
  });

  it('excludes non-V2/V3 examples from context mode and derives valid V2/V3 gaps cleanly', async () => {
    const { loadPackById } = await import('../src/content/loader');
    const corePack = await loadPackById('core-tenses-a2');
    const coreVerbs = collectIrregularVerbs([corePack]);

    const contextSession = buildVerbTrainingSession({
      verbs: coreVerbs,
      cards: [],
      mode: 'context',
      limit: 20,
    });

    // 'make' has example "He is making coffee right now." (Present Continuous) and must NOT appear as "make (___)"
    expect(contextSession.some((p) => p.verb.v1 === 'make')).toBe(false);
    for (const prompt of contextSession) {
      expect(prompt.gapSentence).toContain('___');
      expect(prompt.gapSentence).not.toMatch(/^\w+\s+\(___\)$/);
    }

    const buyPrompt = contextSession.find((p) => p.verb.v1 === 'buy');
    expect(buyPrompt).toBeDefined();
    expect(buyPrompt?.gapSentence).toBe('They ___ a new laptop yesterday.');
    expect(checkVerbContextAnswer(buyPrompt!, 'bought').isCorrect).toBe(true);
  });
});
