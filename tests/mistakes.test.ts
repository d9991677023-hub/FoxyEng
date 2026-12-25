import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadAllPacks } from '../src/content/loader';
import {
  db,
  getActiveMistakes,
  getActiveMistakesFromLogs,
  recordDrillResult,
  type ReviewLogEntry,
} from '../src/core/db/database';
import { buildMistakesSession } from '../src/core/session/builder';

async function clearDb() {
  await db.transaction('rw', db.cards, db.reviewLogs, db.dailyStats, db.settings, async () => {
    await db.cards.clear();
    await db.reviewLogs.clear();
    await db.dailyStats.clear();
    await db.settings.clear();
  });
}

describe('active mistakes aggregation & targeted session builder', () => {
  beforeEach(async () => {
    await clearDb();
  });

  it('deduplicates multi-card log rows per attempt and clears drills after clean correct review', () => {
    const logs: ReviewLogEntry[] = [
      // Attempt 1 (wrong, two cards logged at same timestamp)
      {
        id: 1,
        cardId: 'grammar:g1',
        entityType: 'grammar',
        entityId: 'g1',
        drillId: 'd-cloze-01',
        isCorrect: false,
        usedHint: false,
        isRetry: false,
        rating: 1,
        reviewedAt: '2026-12-24T10:00:00.000Z',
      },
      {
        id: 2,
        cardId: 'lexeme:see',
        entityType: 'lexeme',
        entityId: 'see',
        drillId: 'd-cloze-01',
        isCorrect: false,
        usedHint: false,
        isRetry: false,
        rating: 1,
        reviewedAt: '2026-12-24T10:00:00.000Z',
      },
      // Attempt 2 on d-cloze-02 (correct answer overridden to Again -> still active!)
      {
        id: 3,
        cardId: 'grammar:g2',
        entityType: 'grammar',
        entityId: 'g2',
        drillId: 'd-cloze-02',
        isCorrect: true,
        usedHint: false,
        isRetry: false,
        rating: 1,
        reviewedAt: '2026-12-24T11:00:00.000Z',
      },
      // Attempt 3 on d-cloze-01 (clean correct -> resolves d-cloze-01!)
      {
        id: 4,
        cardId: 'grammar:g1',
        entityType: 'grammar',
        entityId: 'g1',
        drillId: 'd-cloze-01',
        isCorrect: true,
        usedHint: false,
        isRetry: false,
        rating: 3,
        reviewedAt: '2026-12-25T09:00:00.000Z',
      },
    ];

    const active = getActiveMistakesFromLogs(logs);
    expect(active.map((m) => m.drillId)).toEqual(['d-cloze-02']);
    expect(active[0]?.totalMistakes).toBe(1);
    expect(active[0]?.lastMistakeAt).toBe('2026-12-24T11:00:00.000Z');
  });

  it('persists mistakes in Dexie, groups by grammarNodeId, and removes them after clean retry', async () => {
    const catalog = await loadAllPacks();
    const d1 = catalog.drills[0]!;
    const d2 = catalog.drills.find((d) => d.grammarNodeId !== d1.grammarNodeId)!;

    await recordDrillResult({
      drillId: d1.id,
      grammarNodeId: d1.grammarNodeId,
      lexemeIds: d1.lexemeIds,
      isCorrect: false,
      usedHint: false,
      isRetry: false,
      now: new Date('2026-12-25T08:00:00.000Z'),
    });

    await recordDrillResult({
      drillId: d2.id,
      grammarNodeId: d2.grammarNodeId,
      lexemeIds: d2.lexemeIds,
      isCorrect: false,
      usedHint: false,
      isRetry: false,
      now: new Date('2026-12-25T08:05:00.000Z'),
    });

    const mistakes = await getActiveMistakes();
    expect(mistakes.length).toBe(2);

    const grammarGroups = new Set(
      mistakes.map((m) => catalog.drillById.get(m.drillId)?.grammarNodeId)
    );
    expect(grammarGroups.size).toBe(2);

    // Clean correct repeat resolves d1
    await recordDrillResult({
      drillId: d1.id,
      grammarNodeId: d1.grammarNodeId,
      lexemeIds: d1.lexemeIds,
      isCorrect: true,
      usedHint: false,
      isRetry: true,
      ratingOverride: 'good',
      now: new Date('2026-12-25T08:10:00.000Z'),
    });

    const afterFix = await getActiveMistakes();
    expect(afterFix.map((m) => m.drillId)).toEqual([d2.id]);
  });

  it('builds a capped mistakes session from selected drillIds', async () => {
    const catalog = await loadAllPacks();
    const ids = catalog.drills.slice(0, 15).map((d) => d.id);
    const session = buildMistakesSession([...ids, ids[0]!], catalog.packs, { limit: 12 });

    expect(session.warmupCount).toBe(0);
    expect(session.microRuleCount).toBe(0);
    expect(session.items.length).toBe(12);
    expect(
      new Set(
        session.items.map((i) =>
          i.stage !== 'micro_rule' && i.stage !== 'dialogue' ? i.drill.id : ''
        )
      ).size
    ).toBe(12);
  });
});
