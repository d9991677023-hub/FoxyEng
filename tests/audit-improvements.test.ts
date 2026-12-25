import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  db,
  getDialogueLastSeenMapFromLogs,
  getDrillMistakeCountsFromLogs,
  loadProgressSnapshot,
  recordDialogueCompleted,
  recordDrillResult,
  resetAllProgress,
} from '../src/core/db/database';
import {
  countDueCards,
  createNewStoredCard,
  reviewStoredCard,
} from '../src/core/fsrs/scheduler';
import { requestPersistentStorage } from '../src/core/pwa/storagePersistence';
import { collectIrregularVerbs, filterVerbsByPattern } from '../src/core/verbs/trainer';
import { loadPacks } from '../src/content/loader';
import { buildLlmRequest } from '../src/core/writing/llmClient';

describe('Audit core improvements', () => {
  beforeEach(async () => {
    await resetAllProgress();
    await db.settings.clear();
  });

  it('countDueCards separates State.New cards from overdue studied cards', () => {
    const now = new Date('2026-12-25T12:00:00.000Z');
    const fresh1 = createNewStoredCard('grammar', 'g-fresh-1', now);
    const fresh2 = createNewStoredCard('lexeme', 'l-fresh-2', now);

    // Studied card rated "again" becomes Learning and due soon
    const studiedSoon = reviewStoredCard(
      createNewStoredCard('grammar', 'g-due', new Date('2026-12-24T12:00:00.000Z')),
      'again',
      new Date('2026-12-24T12:00:00.000Z')
    ).card;

    // Studied card rated "easy" is scheduled in the future
    const studiedFuture = reviewStoredCard(
      createNewStoredCard('grammar', 'g-future', now),
      'easy',
      now
    ).card;

    const breakdown = countDueCards([fresh1, fresh2, studiedSoon, studiedFuture], now);
    expect(breakdown.fresh).toBe(2);
    expect(breakdown.review).toBe(1);
  });

  it('loadProgressSnapshot computes mistakes and dialogue recency in a single snapshot', async () => {
    const t1 = new Date('2026-12-25T10:00:00.000Z');
    const t2 = new Date('2026-12-25T11:00:00.000Z');

    await recordDrillResult({
      drillId: 'drill-1',
      grammarNodeId: 'g-1',
      lexemeIds: ['l-1', 'l-2'],
      isCorrect: false,
      usedHint: false,
      isRetry: false,
      now: t1,
    });
    await recordDialogueCompleted('dlg-1', 'g-1', t2);

    const snapshot = await loadProgressSnapshot();
    expect(snapshot.reviewLogsCount).toBe(snapshot.reviewLogs.length);
    expect(snapshot.activeMistakes.map((m) => m.drillId)).toEqual(['drill-1']);
    expect(snapshot.drillMistakeCounts['drill-1']).toBe(1);
    expect(snapshot.lastDialogueSeenMap['dlg-1']).toBe(t2.toISOString());

    // Pure helpers match snapshot outputs
    expect(getDrillMistakeCountsFromLogs(snapshot.reviewLogs)).toEqual(
      snapshot.drillMistakeCounts
    );
    expect(getDialogueLastSeenMapFromLogs(snapshot.reviewLogs)).toEqual(
      snapshot.lastDialogueSeenMap
    );
  });

  it('requestPersistentStorage handles unsupported, already-persisted, granted, denied and throwing storage APIs', async () => {
    expect(await requestPersistentStorage(undefined)).toBe('unsupported');
    expect(await requestPersistentStorage({})).toBe('unsupported');

    expect(
      await requestPersistentStorage({
        storage: {
          persisted: async () => true,
          persist: async () => false,
        },
      })
    ).toBe('persisted');

    expect(
      await requestPersistentStorage({
        storage: {
          persisted: async () => false,
          persist: async () => true,
        },
      })
    ).toBe('persisted');

    expect(
      await requestPersistentStorage({
        storage: {
          persisted: async () => false,
          persist: async () => false,
        },
      })
    ).toBe('denied');

    expect(
      await requestPersistentStorage({
        storage: {
          persisted: async () => {
            throw new Error('blocked');
          },
          persist: async () => true,
        },
      })
    ).toBe('denied');
  });

  it('filterVerbsByPattern supports OTHER (A-B-A) verbs like become/come/run', async () => {
    const catalog = await loadPacks(['irregular-verbs-core']);
    const verbs = collectIrregularVerbs(catalog.packs);
    const otherVerbs = filterVerbsByPattern(verbs, 'OTHER');
    expect(otherVerbs.length).toBeGreaterThanOrEqual(3);
    expect(otherVerbs.every((v) => v.pattern === 'OTHER')).toBe(true);
    expect(otherVerbs.map((v) => v.v1)).toEqual(expect.arrayContaining(['become', 'come', 'run']));
  });

  it('buildLlmRequest uses gemini-2.5-flash by default and puts key in x-goog-api-key header', () => {
    const req = buildLlmRequest(
      { provider: 'gemini', baseUrl: '', model: '', apiKey: 'AIzaSecret' },
      'Check my text'
    );
    expect(req.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'
    );
    expect(req.url).not.toContain('key=');
    expect((req.init.headers as Record<string, string>)['x-goog-api-key']).toBe('AIzaSecret');
  });
});
