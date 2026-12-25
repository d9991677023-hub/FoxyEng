import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadPacks } from '../src/content/loader';
import { computeWeakSpots } from '../src/core/analytics/metrics';
import {
  db,
  ensureCardsSeeded,
  getActiveMistakes,
  getAllCards,
  getAllDailyStats,
  getAllReviewLogs,
  markSessionCompleted,
  recordDialogueCompleted,
  recordDrillResult,
  resetAllProgress,
} from '../src/core/db/database';
import { checkDrillAnswer } from '../src/core/evaluator/checker';
import { buildDailySession, enqueueRetryItem } from '../src/core/session/builder';

describe('session E2E integration smoke (fake-indexeddb)', () => {
  beforeEach(async () => {
    await db.open();
    await resetAllProgress();
    await db.settings.clear();
  });

  it('runs a full session flow: build by preset → wrong answer → retry → softWarning → dialogue → analytics', async () => {
    const now = new Date('2026-12-25T10:00:00.000Z');
    const catalog = await loadPacks(['core-tenses-a2', 'b1-modals-articles']);

    await ensureCardsSeeded(
      catalog.grammarNodes.map((g) => g.id),
      catalog.lexemes.map((l) => l.id)
    );

    const initialCards = await getAllCards();
    const quick = buildDailySession({
      grammarNodes: catalog.grammarNodes,
      drills: catalog.drills,
      dialogues: catalog.dialogues,
      cards: initialCards,
      now,
      sessionLength: 'quick',
    });
    const deep = buildDailySession({
      grammarNodes: catalog.grammarNodes,
      drills: catalog.drills,
      dialogues: catalog.dialogues,
      cards: initialCards,
      now,
      sessionLength: 'deep',
    });

    expect(deep.warmupCount + deep.drillCount).toBeGreaterThan(
      quick.warmupCount + quick.drillCount
    );
    expect(quick.dialogueCount).toBe(1);

    // Find a morph_drill with a contraction so we can test wrong answer + softWarningRu
    const morphDrill = catalog.drills.find(
      (d) => d.type === 'morph_drill' && d.canonicalAnswer.includes("didn't")
    );
    expect(morphDrill).toBeDefined();

    // 1. Wrong answer queues a retry and records active mistake
    const wrong = checkDrillAnswer(morphDrill!, {
      type: 'morph_drill',
      text: "They didn't bought a new laptop yesterday",
    });
    expect(wrong.isCorrect).toBe(false);
    expect(wrong.diff?.some((t) => t.status === 'equal' && t.text === "didn't")).toBe(true);

    const queued = enqueueRetryItem(quick.items, morphDrill!, 1);
    expect(queued.length).toBe(quick.items.length + 1);

    await recordDrillResult({
      drillId: morphDrill!.id,
      grammarNodeId: morphDrill!.grammarNodeId,
      lexemeIds: morphDrill!.lexemeIds,
      isCorrect: false,
      usedHint: false,
      isRetry: false,
      ratingOverride: 'again',
      now,
    });

    const mistakesAfterFail = await getActiveMistakes();
    expect(mistakesAfterFail.some((m) => m.drillId === morphDrill!.id)).toBe(true);

    // 2. Retry answered without apostrophe: counts as correct with softWarningRu and clears mistake
    const retryOk = checkDrillAnswer(morphDrill!, {
      type: 'morph_drill',
      text: 'They didnt buy a new laptop yesterday',
    });
    expect(retryOk.isCorrect).toBe(true);
    expect(retryOk.softWarningRu).toBeDefined();

    await recordDrillResult({
      drillId: morphDrill!.id,
      grammarNodeId: morphDrill!.grammarNodeId,
      lexemeIds: morphDrill!.lexemeIds,
      isCorrect: true,
      usedHint: false,
      isRetry: true,
      ratingOverride: 'good',
      now: new Date(now.getTime() + 60_000),
    });

    const mistakesAfterRetry = await getActiveMistakes();
    expect(mistakesAfterRetry.some((m) => m.drillId === morphDrill!.id)).toBe(false);

    // 3. Complete dialogue and session
    const dlg = catalog.dialogues[0]!;
    await recordDialogueCompleted(dlg.id, dlg.grammarNodeIds[0]!, new Date(now.getTime() + 120_000));
    await markSessionCompleted(new Date(now.getTime() + 120_000));

    const [cards, logs, stats] = await Promise.all([
      getAllCards(),
      getAllReviewLogs(),
      getAllDailyStats(),
    ]);

    expect(logs.length).toBeGreaterThanOrEqual(2);
    expect(stats.some((s) => s.sessionsCompleted >= 1 && s.completedDrills >= 2)).toBe(true);

    const weakSpots = computeWeakSpots(catalog.grammarNodes, catalog.drills, cards, logs);
    expect(weakSpots.length).toBe(catalog.grammarNodes.length);
  });
});
