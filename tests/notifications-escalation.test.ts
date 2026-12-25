import { describe, expect, it } from 'vitest';
import {
  computeNextEscalation,
  getEscalationSchedule,
  getNotificationPreview,
  isInQuietHours,
} from '../src/core/notifications/escalation';

const BASE_INPUT = {
  reminderTime: '19:30',
  quietHoursStart: '23:00',
  quietHoursEnd: '08:30',
  localDate: '2026-12-25',
  completedToday: false,
  streak: 6,
  dueCount: 9,
  weakTopic: 'Present Perfect vs Past Simple',
  lastSentDate: null,
  lastSentStage: null,
} as const;

describe('notification escalation engine (gentle / duolingo / drama)', () => {
  it('computes expected schedules for all 3 nag levels', () => {
    const gentle = getEscalationSchedule('gentle', '19:30');
    expect(gentle.map((s) => `${s.stage}@${s.timeLabel}`)).toEqual(['evening@19:30']);

    const duolingo = getEscalationSchedule('duolingo', '19:30');
    expect(duolingo.map((s) => `${s.stage}@${s.timeLabel}`)).toEqual([
      'evening@19:30',
      'nudge@21:00',
      'final@22:15',
    ]);

    const drama = getEscalationSchedule('drama', '19:30');
    expect(drama.map((s) => `${s.stage}@${s.timeLabel}`)).toEqual([
      'noon@13:30',
      'evening@19:30',
      'nudge@21:00',
      'final@22:15',
    ]);
  });

  it('stops sending reminders once completedToday is true', () => {
    const decision = computeNextEscalation({
      ...BASE_INPUT,
      nagLevel: 'drama',
      localMinutes: 22 * 60 + 20,
      completedToday: true,
    });
    expect(decision.shouldSend).toBe(false);
    expect(decision.reason).toBe('completed_today');
    expect(decision.badgeCount).toBe(0);
  });

  it('respects quiet hours crossing midnight (23:00 -> 08:30) and same-day ranges', () => {
    expect(isInQuietHours(23 * 60, '23:00', '08:30')).toBe(true);
    expect(isInQuietHours(23 * 60 + 45, '23:00', '08:30')).toBe(true);
    expect(isInQuietHours(2 * 60, '23:00', '08:30')).toBe(true);
    expect(isInQuietHours(8 * 60 + 29, '23:00', '08:30')).toBe(true);
    expect(isInQuietHours(8 * 60 + 30, '23:00', '08:30')).toBe(false);
    expect(isInQuietHours(22 * 60 + 59, '23:00', '08:30')).toBe(false);

    // Same-day quiet window
    expect(isInQuietHours(3 * 60, '01:00', '06:00')).toBe(true);
    expect(isInQuietHours(7 * 60, '01:00', '06:00')).toBe(false);

    const quietDecision = computeNextEscalation({
      ...BASE_INPUT,
      nagLevel: 'drama',
      localMinutes: 23 * 60 + 15,
    });
    expect(quietDecision.shouldSend).toBe(false);
    expect(quietDecision.reason).toBe('quiet_hours');
  });

  it('deduplicates stages within the same day and advances to later stages cleanly', () => {
    // Before 19:30 in duolingo mode -> before_schedule
    const early = computeNextEscalation({
      ...BASE_INPUT,
      nagLevel: 'duolingo',
      localMinutes: 19 * 60,
    });
    expect(early.shouldSend).toBe(false);
    expect(early.reason).toBe('before_schedule');

    // At 19:30 -> evening stage fires
    const evening = computeNextEscalation({
      ...BASE_INPUT,
      nagLevel: 'duolingo',
      localMinutes: 19 * 60 + 30,
    });
    expect(evening.shouldSend).toBe(true);
    expect(evening.stage).toBe('evening');
    expect(evening.body).toContain('Present Perfect vs Past Simple');

    // At 20:00 with evening already sent today -> skipped
    const duplicateEvening = computeNextEscalation({
      ...BASE_INPUT,
      nagLevel: 'duolingo',
      localMinutes: 20 * 60,
      lastSentDate: '2026-12-25',
      lastSentStage: 'evening',
    });
    expect(duplicateEvening.shouldSend).toBe(false);
    expect(duplicateEvening.reason).toBe('already_sent');

    // At 21:00 with evening already sent -> advances to nudge
    const nudge = computeNextEscalation({
      ...BASE_INPUT,
      nagLevel: 'duolingo',
      localMinutes: 21 * 60,
      lastSentDate: '2026-12-25',
      lastSentStage: 'evening',
    });
    expect(nudge.shouldSend).toBe(true);
    expect(nudge.stage).toBe('nudge');
    expect(nudge.body).toContain('Present Perfect vs Past Simple');
    expect(nudge.body).toContain('6');

    // At 22:15 with nudge already sent -> advances to final
    const final = computeNextEscalation({
      ...BASE_INPUT,
      nagLevel: 'duolingo',
      localMinutes: 22 * 60 + 15,
      lastSentDate: '2026-12-25',
      lastSentStage: 'nudge',
    });
    expect(final.shouldSend).toBe(true);
    expect(final.stage).toBe('final');
    expect(final.title).toContain('6');

    // Next day resets deduplication even if yesterday sent final
    const nextDay = computeNextEscalation({
      ...BASE_INPUT,
      nagLevel: 'drama',
      localDate: '2026-12-26',
      localMinutes: 13 * 60 + 30,
      lastSentDate: '2026-12-25',
      lastSentStage: 'final',
    });
    expect(nextDay.shouldSend).toBe(true);
    expect(nextDay.stage).toBe('noon');
  });

  it('handles gentle mode single reminder and missing weakTopic gracefully', () => {
    const gentle = computeNextEscalation({
      ...BASE_INPUT,
      nagLevel: 'gentle',
      localMinutes: 22 * 60 + 30,
      weakTopic: null,
    });
    expect(gentle.shouldSend).toBe(true);
    expect(gentle.stage).toBe('evening');
    expect(gentle.body).not.toContain('{weakTopic}');
    expect(gentle.body).toContain('9');

    const preview = getNotificationPreview('drama', '19:30', {
      streak: 10,
      dueCount: 4,
      weakTopic: 'First vs Second Conditional',
    });
    expect(preview.scheduleSummary).toBe('13:30 → 19:30 → 21:00 → 22:15');
    expect(preview.body).toContain('First vs Second Conditional');
    expect(preview.title).toContain('10');
  });
});
