import { describe, expect, it } from 'vitest';
import { loadPacks } from '../src/content/loader';
import { computeStreak } from '../src/core/db/database';
import {
  createNewStoredCard,
  previewNextIntervals,
  ratingFromAttempt,
  reviewStoredCard,
  selectDueCards,
} from '../src/core/fsrs/scheduler';
import { buildDailySession, enqueueRetryItem } from '../src/core/session/builder';

describe('FSRS scheduler wrapper', () => {
  const baseTime = new Date('2026-12-25T09:00:00.000Z');

  it('creates new cards as due immediately and updates state on review', () => {
    const card = createNewStoredCard('grammar', 'past-simple-vs-present-perfect', baseTime);
    expect(card.reps).toBe(0);
    expect(card.id).toBe('grammar:past-simple-vs-present-perfect');

    const goodOutcome = reviewStoredCard(card, 'good', baseTime);
    expect(goodOutcome.card.reps).toBe(1);
    expect(goodOutcome.nextDue.getTime()).toBeGreaterThan(baseTime.getTime());

    const easyOutcome = reviewStoredCard(card, 'easy', baseTime);
    expect(easyOutcome.nextDue.getTime()).toBeGreaterThan(goodOutcome.nextDue.getTime());
  });

  it('previews intervals for all 4 ratings in ascending order', () => {
    const card = createNewStoredCard('lexeme', 'go', baseTime);
    const preview = previewNextIntervals(card, baseTime);
    expect(preview.again.getTime()).toBeLessThanOrEqual(preview.hard.getTime());
    expect(preview.hard.getTime()).toBeLessThanOrEqual(preview.good.getTime());
    expect(preview.good.getTime()).toBeLessThanOrEqual(preview.easy.getTime());
  });

  it('selects due cards prioritizing already-studied overdue cards over new ones', () => {
    const newCard = createNewStoredCard('lexeme', 'see', baseTime);
    const reviewed = reviewStoredCard(
      createNewStoredCard('grammar', 'past-simple-vs-present-perfect', baseTime),
      'good',
      baseTime
    ).card;

    const later = new Date(new Date(reviewed.due).getTime() + 60_000);
    const due = selectDueCards([newCard, reviewed], later);
    expect(due[0]?.id).toBe(reviewed.id);
    expect(due[1]?.id).toBe(newCard.id);

    const beforeDue = new Date(baseTime.getTime() + 1_000);
    const dueBefore = selectDueCards([newCard, reviewed], beforeDue);
    expect(dueBefore.map((c) => c.id)).toEqual([newCard.id]);
  });

  it('maps drill attempt outcomes to FSRS ratings', () => {
    expect(ratingFromAttempt(false, false, false)).toBe('again');
    expect(ratingFromAttempt(true, true, false)).toBe('hard');
    expect(ratingFromAttempt(true, false, true)).toBe('hard');
    expect(ratingFromAttempt(true, false, false)).toBe('good');
  });
});

describe('session builder and streak calculation', () => {
  const baseTime = new Date('2026-12-25T09:00:00.000Z');

  it('builds a session with warmup, micro_rule, and drills covering all 5 types', async () => {
    const catalog = await loadPacks(['core-tenses-a2']);
    const cards = [
      ...catalog.grammarNodes.map((g) => createNewStoredCard('grammar', g.id, baseTime)),
      ...catalog.lexemes.map((l) => createNewStoredCard('lexeme', l.id, baseTime)),
    ];

    const session = buildDailySession({
      grammarNodes: catalog.grammarNodes,
      drills: catalog.drills,
      cards,
      now: baseTime,
      maxWarmup: 2,
      maxDrills: 8,
    });

    expect(session.warmupCount).toBe(2);
    expect(session.microRuleCount).toBe(1);
    expect(session.drillCount).toBe(8);

    // Stages appear in order: warmup -> micro_rule -> drill
    expect(session.items[0]?.stage).toBe('warmup');
    expect(session.items[2]?.stage).toBe('micro_rule');
    expect(session.items[3]?.stage).toBe('drill');

    const drillTypes = new Set(
      session.items
        .filter(
          (i): i is Extract<typeof i, { drill: unknown }> =>
            i.stage !== 'micro_rule' && i.stage !== 'dialogue'
        )
        .map((i) => i.drill.type)
    );
    expect(drillTypes.size).toBe(5);
  });

  it('enqueues failed drills at the tail of the session queue', async () => {
    const catalog = await loadPacks(['core-tenses-a2']);
    const cards = catalog.grammarNodes.map((g) => createNewStoredCard('grammar', g.id, baseTime));
    const session = buildDailySession({
      grammarNodes: catalog.grammarNodes,
      drills: catalog.drills,
      cards,
      now: baseTime,
    });

    const firstDrill = catalog.drills[0];
    expect(firstDrill).toBeDefined();
    const updated = enqueueRetryItem(session.items, firstDrill!, 1);
    expect(updated.length).toBe(session.items.length + 1);
    const tail = updated[updated.length - 1];
    expect(tail?.stage).toBe('retry');
    if (tail && tail.stage !== 'micro_rule' && tail.stage !== 'dialogue') {
      expect(tail.isRetry).toBe(true);
      expect(tail.drill.id).toBe(firstDrill!.id);
    }
  });

  it('computes consecutive daily streak with weekly Streak Freeze', () => {
    const stats = [
      { date: '2026-12-24', completedDrills: 5, correctDrills: 4, mistakes: 1, sessionsCompleted: 1 },
      { date: '2026-12-23', completedDrills: 8, correctDrills: 8, mistakes: 0, sessionsCompleted: 1 },
      { date: '2026-12-21', completedDrills: 3, correctDrills: 2, mistakes: 1, sessionsCompleted: 1 },
    ];
    // 2026-12-22 (1-day gap) is covered by the weekly auto-freeze → 3 active days
    expect(computeStreak(stats, new Date('2026-12-25T12:00:00'))).toBe(3);
    expect(
      computeStreak(
        [
          { date: '2026-12-25', completedDrills: 1, correctDrills: 1, mistakes: 0, sessionsCompleted: 0 },
          ...stats,
        ],
        new Date('2026-12-25T12:00:00')
      )
    ).toBe(4);
    // 2-day gap (missed 21st and 22nd) breaks the streak at 2
    const statsWithTwoDayGap = [
      { date: '2026-12-24', completedDrills: 5, correctDrills: 4, mistakes: 1, sessionsCompleted: 1 },
      { date: '2026-12-23', completedDrills: 8, correctDrills: 8, mistakes: 0, sessionsCompleted: 1 },
      { date: '2026-12-20', completedDrills: 3, correctDrills: 2, mistakes: 1, sessionsCompleted: 1 },
    ];
    expect(computeStreak(statsWithTwoDayGap, new Date('2026-12-25T12:00:00'))).toBe(2);
  });

  it('rotates drills using drillLastSeenMap so consecutive sessions serve fresh drills', async () => {
    const { buildDrillLastSeenMap } = await import('../src/core/session/builder');
    const catalog = await loadPacks(['core-tenses-a2']);
    const now = new Date('2026-12-25T10:00:00.000Z');
    const first = buildDailySession({
      grammarNodes: catalog.grammarNodes,
      drills: catalog.drills,
      cards: [],
      now,
      sessionLength: 'quick',
    });
    const firstDrillIds = first.items
      .filter((i): i is Extract<typeof i, { drill: unknown }> => 'drill' in i)
      .map((i) => i.drill.id);

    const lastSeenMap = buildDrillLastSeenMap(
      firstDrillIds.map((drillId) => ({ drillId, reviewedAt: now.toISOString() }))
    );

    const second = buildDailySession({
      grammarNodes: catalog.grammarNodes,
      drills: catalog.drills,
      cards: [],
      now: new Date(now.getTime() + 60_000),
      sessionLength: 'quick',
      drillLastSeenMap: lastSeenMap,
    });
    const secondDrillIds = second.items
      .filter((i): i is Extract<typeof i, { drill: unknown }> => 'drill' in i)
      .map((i) => i.drill.id);

    expect(secondDrillIds.length).toBeGreaterThan(0);
    expect(secondDrillIds.every((id) => !firstDrillIds.includes(id))).toBe(true);
  });
});
