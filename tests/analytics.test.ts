import { describe, expect, it } from 'vitest';
import { State } from 'ts-fsrs';
import { loadAllPacks } from '../src/content/loader';
import {
  computeActivityHeatmap,
  computeMaturityDistribution,
  computeRetentionStats,
  computeWeakSpots,
  computeWorkloadForecast,
} from '../src/core/analytics/metrics';
import type { ReviewLogEntry } from '../src/core/db/database';
import { createNewStoredCard, reviewStoredCard, type StoredCard } from '../src/core/fsrs/scheduler';

describe('FSRS analytics metrics engine', () => {
  const now = new Date('2026-12-25T12:00:00.000Z');

  it('computes True Retention excluding initial introduction per card across 7/30/90d windows', () => {
    const logs: ReviewLogEntry[] = [
      // Card A: intro (excluded) + repeat pass (2 days ago) + repeat fail (15 days ago)
      {
        id: 1,
        cardId: 'grammar:a',
        entityType: 'grammar',
        entityId: 'a',
        drillId: 'd1',
        isCorrect: true,
        usedHint: false,
        isRetry: false,
        rating: 3,
        reviewedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 2,
        cardId: 'grammar:a',
        entityType: 'grammar',
        entityId: 'a',
        drillId: 'd1',
        isCorrect: false,
        usedHint: false,
        isRetry: false,
        rating: 1,
        reviewedAt: '2026-12-10T10:00:00.000Z',
      },
      {
        id: 3,
        cardId: 'grammar:a',
        entityType: 'grammar',
        entityId: 'a',
        drillId: 'd1',
        isCorrect: true,
        usedHint: false,
        isRetry: false,
        rating: 3,
        reviewedAt: '2026-12-23T10:00:00.000Z',
      },
      // Card B: intro (excluded) + old repeat pass (50 days ago)
      {
        id: 4,
        cardId: 'lexeme:b',
        entityType: 'lexeme',
        entityId: 'b',
        drillId: 'd2',
        isCorrect: true,
        usedHint: false,
        isRetry: false,
        rating: 3,
        reviewedAt: '2026-10-10T10:00:00.000Z',
      },
      {
        id: 5,
        cardId: 'lexeme:b',
        entityType: 'lexeme',
        entityId: 'b',
        drillId: 'd2',
        isCorrect: true,
        usedHint: false,
        isRetry: false,
        rating: 4,
        reviewedAt: '2026-11-05T10:00:00.000Z',
      },
    ];

    const r7 = computeRetentionStats(logs, 7, now);
    expect(r7.totalReviews).toBe(1);
    expect(r7.passedReviews).toBe(1);
    expect(r7.retentionPct).toBe(100);
    expect(r7.dailySeries.length).toBe(7);

    const r30 = computeRetentionStats(logs, 30, now);
    expect(r30.totalReviews).toBe(2);
    expect(r30.passedReviews).toBe(1);
    expect(r30.retentionPct).toBe(50);

    const r90 = computeRetentionStats(logs, 90, now);
    expect(r90.totalReviews).toBe(3);
    expect(r90.passedReviews).toBe(2);
    expect(r90.retentionPct).toBe(67);
  });

  it('computes maturity distribution across New, Learning, Young (<21d), and Mature (>=21d)', () => {
    const cNew = createNewStoredCard('lexeme', 'a', now);
    const cLearning: StoredCard = { ...createNewStoredCard('lexeme', 'b', now), state: State.Learning };
    const cYoung: StoredCard = {
      ...createNewStoredCard('lexeme', 'c', now),
      state: State.Review,
      scheduled_days: 10,
    };
    const cMature: StoredCard = {
      ...createNewStoredCard('lexeme', 'd', now),
      state: State.Review,
      scheduled_days: 30,
    };

    expect(computeMaturityDistribution([cNew, cLearning, cYoung, cMature])).toEqual({
      new: 1,
      learning: 1,
      young: 1,
      mature: 1,
      total: 4,
    });
  });

  it('computes 14-day workload forecast and average retrievability', () => {
    const studied = reviewStoredCard(
      createNewStoredCard('grammar', 'g1', new Date('2026-12-20T12:00:00.000Z')),
      'good',
      new Date('2026-12-20T12:00:00.000Z')
    ).card;
    const dueIn3Days: StoredCard = {
      ...studied,
      id: 'grammar:g2',
      entityId: 'g2',
      state: State.Review,
      due: '2026-12-28T12:00:00.000Z',
    };

    const forecast = computeWorkloadForecast([studied, dueIn3Days], 14, now);
    expect(forecast.days.length).toBe(14);
    expect(forecast.days[0]?.count).toBe(1); // overdue card grouped into Today
    expect(forecast.days[3]?.count).toBe(1); // due in 3 days
    expect(forecast.averageRetrievabilityPct).toBeGreaterThan(0);
    expect(forecast.averageRetrievabilityPct).toBeLessThanOrEqual(100);
  });

  it('ranks grammar weak spots from critical to solid', async () => {
    const catalog = await loadAllPacks();
    const g1 = catalog.grammarNodes[0]!;
    const g2 = catalog.grammarNodes[1]!;

    const cards: StoredCard[] = [
      { ...createNewStoredCard('grammar', g1.id, now), lapses: 3, stability: 1.2 },
      { ...createNewStoredCard('grammar', g2.id, now), lapses: 0, stability: 14.5 },
    ];

    const logs: ReviewLogEntry[] = [
      {
        id: 1,
        cardId: `grammar:${g1.id}`,
        entityType: 'grammar',
        entityId: g1.id,
        drillId: 'd-1',
        isCorrect: false,
        usedHint: false,
        isRetry: false,
        rating: 1,
        reviewedAt: '2026-12-24T10:00:00.000Z',
      },
      {
        id: 2,
        cardId: `grammar:${g2.id}`,
        entityType: 'grammar',
        entityId: g2.id,
        drillId: 'd-2',
        isCorrect: true,
        usedHint: false,
        isRetry: false,
        rating: 3,
        reviewedAt: '2026-12-24T11:00:00.000Z',
      },
    ];

    const spots = computeWeakSpots([g1, g2], catalog.drills, cards, logs);
    expect(spots[0]?.grammarNodeId).toBe(g1.id);
    expect(spots[0]?.status).toBe('critical');
    expect(spots[1]?.grammarNodeId).toBe(g2.id);
    expect(spots[1]?.status).toBe('solid');
  });

  it('computes 60-day activity heatmap with intensity levels 0..4', () => {
    const heatmap = computeActivityHeatmap(
      [
        { date: '2026-12-25', completedDrills: 18, correctDrills: 16, mistakes: 2, sessionsCompleted: 1 },
        { date: '2026-12-24', completedDrills: 6, correctDrills: 5, mistakes: 1, sessionsCompleted: 1 },
      ],
      60,
      now
    );

    expect(heatmap.length).toBe(60);
    expect(heatmap[59]?.level).toBe(4);
    expect(heatmap[58]?.level).toBe(2);
    expect(heatmap[0]?.level).toBe(0);
  });
});
