import { beforeAll, describe, expect, it } from 'vitest';
import { loadPacks, type ContentCatalog } from '../src/content/loader';
import {
  computeStreakWithFreeze,
  formatLocalDate,
  type DailyStatEntry,
} from '../src/core/db/database';
import {
  clearSessionDraft,
  hydrateSessionItems,
  loadSessionDraft,
  parseSessionDraft,
  saveSessionDraft,
  SESSION_DRAFT_STORAGE_KEY,
  SESSION_DRAFT_TTL_MS,
  type SessionDraft,
  type StorageLike,
} from '../src/core/session/draft';

function makeStat(date: Date, drills = 5): DailyStatEntry {
  return {
    date: formatLocalDate(date),
    completedDrills: drills,
    correctDrills: drills,
    mistakes: 0,
    sessionsCompleted: 1,
  };
}

function dayOffset(base: Date, deltaDays: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + deltaDays);
  return d;
}

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

let catalog: ContentCatalog;

beforeAll(async () => {
  catalog = await loadPacks(['core-tenses-a2']);
});

describe('computeStreakWithFreeze', () => {
  // Wednesday, 2026-12-23
  const wednesday = new Date(2026, 11, 23, 15, 0, 0);

  it('computes a normal consecutive streak with freeze available', () => {
    const stats = [makeStat(wednesday), makeStat(dayOffset(wednesday, -1)), makeStat(dayOffset(wednesday, -2))];
    const status = computeStreakWithFreeze(stats, wednesday);
    expect(status.streak).toBe(3);
    expect(status.freezeAvailable).toBe(true);
    expect(status.freezeUsedThisWeek).toBe(false);
    expect(status.frozenDates).toEqual([]);
  });

  it('preserves streak across a single missed day using the weekly freeze', () => {
    // Active Mon & Wed, missed Tue
    const stats = [makeStat(wednesday), makeStat(dayOffset(wednesday, -2)), makeStat(dayOffset(wednesday, -3))];
    const status = computeStreakWithFreeze(stats, wednesday);
    expect(status.streak).toBe(3);
    expect(status.freezeUsedThisWeek).toBe(true);
    expect(status.freezeAvailable).toBe(false);
    expect(status.frozenDates).toEqual([formatLocalDate(dayOffset(wednesday, -1))]);
  });

  it('resets streak when 2 consecutive days are missed', () => {
    // Active Sun (-3) and Wed (0), missed Mon (-2) and Tue (-1)
    const stats = [makeStat(wednesday), makeStat(dayOffset(wednesday, -3))];
    const status = computeStreakWithFreeze(stats, wednesday);
    expect(status.streak).toBe(1);
    expect(status.frozenDates).toEqual([]);
  });

  it('allows one freeze per ISO calendar week across two weeks', () => {
    // Wed Dec 23 (W52) active, Tue Dec 22 missed (W52 freeze), Mon Dec 21 active,
    // Sun Dec 20 active, Sat Dec 19 missed (W51 freeze), Fri Dec 18 active
    const stats = [
      makeStat(wednesday),
      makeStat(dayOffset(wednesday, -2)),
      makeStat(dayOffset(wednesday, -3)),
      makeStat(dayOffset(wednesday, -5)),
    ];
    const status = computeStreakWithFreeze(stats, wednesday);
    expect(status.streak).toBe(4);
    expect(status.freezeUsedThisWeek).toBe(true);
    expect(status.frozenDates.length).toBe(2);
  });

  it('returns fresh freeze quota in a new ISO week when last week used one', () => {
    // Mon Dec 28 (W53) active, Sun Dec 27 (W52) active, Sat Dec 26 (W52) missed (W52 freeze), Fri Dec 25 active
    const nextMonday = new Date(2026, 11, 28, 12, 0, 0);
    const stats = [
      makeStat(nextMonday),
      makeStat(dayOffset(nextMonday, -1)),
      makeStat(dayOffset(nextMonday, -3)),
    ];
    const status = computeStreakWithFreeze(stats, nextMonday);
    expect(status.streak).toBe(3);
    expect(status.freezeUsedThisWeek).toBe(false);
    expect(status.freezeAvailable).toBe(true);
  });
});

describe('sessionDraft persistence & TTL', () => {
  const now = new Date('2026-12-25T10:00:00.000Z');

  function makeValidDraft(updatedAt = now.toISOString()): SessionDraft {
    const nodeId = catalog.grammarNodes[0]!.id;
    const drillId = catalog.drills[0]!.id;
    const dialogueId = catalog.dialogues[0]!.id;
    return {
      version: 1,
      mode: 'daily',
      items: [
        { uid: 'u1', stage: 'micro_rule', grammarNodeId: nodeId },
        { uid: 'u2', stage: 'drill', drillId, isRetry: false },
        { uid: 'u3', stage: 'dialogue', dialogueId },
      ],
      currentIndex: 1,
      retryCounter: 0,
      warmupCount: 0,
      microRuleCount: 1,
      drillCount: 1,
      dialogueCount: 1,
      correctCount: 0,
      mistakeCount: 0,
      retriedDrillIds: [],
      updatedAt,
    };
  }

  it('saves, loads, and hydrates a valid draft within 12h', () => {
    const storage = createMemoryStorage();
    const draft = makeValidDraft();
    saveSessionDraft(draft, storage);

    const loaded = loadSessionDraft(new Date(now.getTime() + 60 * 60 * 1000), storage);
    expect(loaded).toEqual(draft);

    const hydrated = hydrateSessionItems(loaded!, catalog);
    expect(hydrated).not.toBeNull();
    expect(hydrated!.items.length).toBe(3);
    expect(hydrated!.adjustedIndex).toBe(1);

    clearSessionDraft(storage);
    expect(loadSessionDraft(now, storage)).toBeNull();
  });

  it('expires and clears drafts older than 12 hours', () => {
    const storage = createMemoryStorage();
    const stale = makeValidDraft(new Date(now.getTime() - SESSION_DRAFT_TTL_MS - 1000).toISOString());
    saveSessionDraft(stale, storage);

    expect(loadSessionDraft(now, storage)).toBeNull();
    expect(storage.getItem(SESSION_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it('rejects malformed JSON safely', () => {
    expect(parseSessionDraft('{broken json', now)).toBeNull();
    expect(parseSessionDraft(JSON.stringify({ version: 2 }), now)).toBeNull();
  });
});
