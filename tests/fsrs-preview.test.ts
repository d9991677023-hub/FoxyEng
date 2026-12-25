import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, recordDrillResult } from '../src/core/db/database';
import {
  createNewStoredCard,
  deriveDefaultRating,
  formatIntervalRu,
  previewNextIntervals,
} from '../src/core/fsrs/scheduler';

async function clearDb() {
  await db.transaction('rw', db.cards, db.reviewLogs, db.dailyStats, async () => {
    await db.cards.clear();
    await db.reviewLogs.clear();
    await db.dailyStats.clear();
  });
}

describe('FSRS preview, interval formatting, and single-write override', () => {
  const baseTime = new Date('2026-12-25T10:00:00.000Z');

  beforeEach(async () => {
    await clearDb();
  });

  it('returns monotonic forecast dates from scheduler.repeat() for all 4 ratings', () => {
    const card = createNewStoredCard('grammar', 'past-simple-vs-present-perfect', baseTime);
    const preview = previewNextIntervals(card, baseTime);

    expect(preview.again.getTime()).toBeLessThanOrEqual(preview.hard.getTime());
    expect(preview.hard.getTime()).toBeLessThanOrEqual(preview.good.getTime());
    expect(preview.good.getTime()).toBeLessThanOrEqual(preview.easy.getTime());
  });

  it('formats intervals cleanly in Russian', () => {
    const mins = (m: number) => new Date(baseTime.getTime() + m * 60_000);
    const days = (d: number) => new Date(baseTime.getTime() + d * 86_400_000);

    expect(formatIntervalRu(mins(1), baseTime)).toBe('меньше 10 мин');
    expect(formatIntervalRu(mins(9), baseTime)).toBe('меньше 10 мин');
    expect(formatIntervalRu(mins(25), baseTime)).toBe('25 мин');
    expect(formatIntervalRu(days(1), baseTime)).toBe('1 дн');
    expect(formatIntervalRu(days(4), baseTime)).toBe('4 дн');
    expect(formatIntervalRu(days(14), baseTime)).toBe('2 нед');
    expect(formatIntervalRu(days(90), baseTime)).toBe('3 мес');
    expect(formatIntervalRu(days(400), baseTime)).toBe('1 г');
  });

  it('derives default FSRS rating from correctness and hint usage', () => {
    expect(deriveDefaultRating({ isCorrect: false, usedHint: false })).toBe('again');
    expect(deriveDefaultRating({ isCorrect: false, usedHint: true })).toBe('again');
    expect(deriveDefaultRating({ isCorrect: true, usedHint: true })).toBe('hard');
    expect(deriveDefaultRating({ isCorrect: true, usedHint: false })).toBe('good');
  });

  it('writes exactly one reviewLog entry per card when overriding rating before advancing', async () => {
    await recordDrillResult({
      drillId: 'd-cloze-01',
      grammarNodeId: 'past-simple-vs-present-perfect',
      lexemeIds: ['see'],
      isCorrect: true,
      usedHint: false,
      isRetry: false,
      ratingOverride: 'easy',
      now: baseTime,
    });

    const logs = await db.reviewLogs.toArray();
    // 1 for grammar card + 1 for lexeme card = 2 rows total (zero duplicate attempts)
    expect(logs.length).toBe(2);
    expect(logs.every((l) => l.rating === 4)).toBe(true); // Rating.Easy === 4

    const stat = await db.dailyStats.toArray();
    expect(stat.length).toBe(1);
    expect(stat[0]?.completedDrills).toBe(1);
    expect(stat[0]?.correctDrills).toBe(1);
  });
});
