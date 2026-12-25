export type NagLevel = 'gentle' | 'duolingo' | 'drama';

export type EscalationStage = 'noon' | 'evening' | 'nudge' | 'final';

export interface NotificationSchedulePreferences {
  nagLevel: NagLevel;
  reminderTime: string; // HH:MM
  quietHoursStart: string; // HH:MM
  quietHoursEnd: string; // HH:MM
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationSchedulePreferences = {
  nagLevel: 'duolingo',
  reminderTime: '19:30',
  quietHoursStart: '23:00',
  quietHoursEnd: '08:30',
};

export interface ScheduledStageSlot {
  stage: EscalationStage;
  minutes: number;
  timeLabel: string;
}

export interface NotificationTemplateVars {
  streak: number;
  dueCount: number;
  weakTopic?: string | null;
}

export interface EscalationInput extends NotificationSchedulePreferences {
  localDate: string; // YYYY-MM-DD (локальная дата пользователя)
  localMinutes: number; // 0..1439 (локальные минуты с полуночи)
  completedToday: boolean;
  streak: number;
  dueCount: number;
  weakTopic?: string | null;
  lastSentDate?: string | null;
  lastSentStage?: EscalationStage | null;
}

export type EscalationSkipReason =
  | 'completed_today'
  | 'quiet_hours'
  | 'before_schedule'
  | 'already_sent'
  | 'due';

export interface EscalationDecision {
  shouldSend: boolean;
  reason: EscalationSkipReason;
  stage: EscalationStage | null;
  title: string | null;
  body: string | null;
  tag: string | null;
  badgeCount: number;
}

export interface NotificationPreview {
  stage: EscalationStage;
  title: string;
  body: string;
  scheduleSummary: string;
  mascotMood: 'idle' | 'happy' | 'thinking' | 'oops';
}

const NOON_MINUTES = 13 * 60 + 30; // 13:30
const DEFAULT_REMINDER_MINUTES = 19 * 60 + 30; // 19:30
const NUDGE_OFFSET_MINUTES = 90;
const FINAL_MINUTES = 22 * 60 + 15; // 22:15
const DEFAULT_QUIET_START = 23 * 60; // 23:00
const DEFAULT_QUIET_END = 8 * 60 + 30; // 08:30

const STAGE_ORDER: Record<EscalationStage, number> = {
  noon: 0,
  evening: 1,
  nudge: 2,
  final: 3,
};

export function parseTimeToMinutes(value: string, fallbackMinutes: number): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return fallbackMinutes;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return fallbackMinutes;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return fallbackMinutes;
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Проверяет, попадает ли текущее локальное время (0..1439) в тихие часы.
 * Корректно обрабатывает переход через полночь (например, 23:00 → 08:30).
 */
export function isInQuietHours(
  localMinutes: number,
  quietHoursStart: string,
  quietHoursEnd: string
): boolean {
  const start = parseTimeToMinutes(quietHoursStart, DEFAULT_QUIET_START);
  const end = parseTimeToMinutes(quietHoursEnd, DEFAULT_QUIET_END);
  const current = ((Math.round(localMinutes) % 1440) + 1440) % 1440;

  if (start === end) {
    return false;
  }
  if (start < end) {
    return current >= start && current < end;
  }
  // Интервал переходит через полночь (например, 23:00..08:30)
  return current >= start || current < end;
}

/**
 * Возвращает упорядоченные ступени напоминаний для выбранного режима настойчивости.
 */
export function getEscalationSchedule(
  nagLevel: NagLevel,
  reminderTime: string
): ScheduledStageSlot[] {
  const reminderMinutes = parseTimeToMinutes(reminderTime, DEFAULT_REMINDER_MINUTES);

  if (nagLevel === 'gentle') {
    return [
      {
        stage: 'evening',
        minutes: reminderMinutes,
        timeLabel: formatMinutesToTime(reminderMinutes),
      },
    ];
  }

  const slots: ScheduledStageSlot[] = [];
  if (nagLevel === 'drama') {
    slots.push({
      stage: 'noon',
      minutes: NOON_MINUTES,
      timeLabel: formatMinutesToTime(NOON_MINUTES),
    });
  }

  slots.push({
    stage: 'evening',
    minutes: reminderMinutes,
    timeLabel: formatMinutesToTime(reminderMinutes),
  });

  const nudgeMinutes = Math.min(23 * 60 + 59, reminderMinutes + NUDGE_OFFSET_MINUTES);
  slots.push({
    stage: 'nudge',
    minutes: nudgeMinutes,
    timeLabel: formatMinutesToTime(nudgeMinutes),
  });

  const finalMinutes =
    FINAL_MINUTES > nudgeMinutes
      ? FINAL_MINUTES
      : Math.min(23 * 60 + 59, Math.max(FINAL_MINUTES, nudgeMinutes + 15));
  slots.push({
    stage: 'final',
    minutes: finalMinutes,
    timeLabel: formatMinutesToTime(finalMinutes),
  });

  slots.sort((a, b) => a.minutes - b.minutes || STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage]);
  return slots;
}

export function renderNotificationTemplate(
  template: string,
  vars: NotificationTemplateVars
): string {
  const safeStreak = Math.max(0, Math.round(vars.streak));
  const safeDue = Math.max(0, Math.round(vars.dueCount));
  const safeTopic = vars.weakTopic?.trim() || 'грамматику';

  return template
    .replaceAll('{streak}', String(safeStreak))
    .replaceAll('{dueCount}', String(safeDue))
    .replaceAll('{weakTopic}', safeTopic);
}

function buildMessageCopy(
  nagLevel: NagLevel,
  stage: EscalationStage,
  vars: NotificationTemplateVars
): { title: string; body: string } {
  const hasWeakTopic = Boolean(vars.weakTopic && vars.weakTopic.trim().length > 0);
  const hasStreak = vars.streak > 0;
  const hasDue = vars.dueCount > 0;

  if (stage === 'noon') {
    const title = 'Дневная разминка с Foxy 🦊';
    const template = hasWeakTopic
      ? 'Всего 3 минуты днём: освежим «{weakTopic}» ({dueCount} к повтору).'
      : hasDue
        ? 'У тебя уже {dueCount} карточек к повтору — самое время сделать короткую паузу на английский!'
        : 'Короткая 3-минутная сессия сейчас спасёт вечерний стрик ({streak} дн.).';
    return { title, body: renderNotificationTemplate(template, vars) };
  }

  if (stage === 'evening') {
    if (nagLevel === 'gentle') {
      const title = 'Время для английского 🦊';
      const template = hasWeakTopic
        ? 'Мягкое напоминание: повторим «{weakTopic}» и сохраним ритм ({streak} дн.).'
        : hasDue
          ? 'К повтору готово {dueCount} карточек. Хватит 5 минут в спокойном темпе.'
          : 'Загляни в FoxyEng на 5 минут — спокойная практика без спешки.';
      return { title, body: renderNotificationTemplate(template, vars) };
    }

    const title = hasStreak ? 'Пора поддержать стрик {streak} дн. 🔥' : 'Лисичка ждёт на тренировку 🦊';
    const template = hasWeakTopic
      ? 'Короткая сессия по теме «{weakTopic}» займёт 5 минут (к повтору: {dueCount}).'
      : hasDue
        ? 'Накопилось {dueCount} карточек FSRS. Сделаем быструю разминку?'
        : '5 минут активного дрилла сегодня — и английский станет заметно увереннее.';
    return {
      title: renderNotificationTemplate(title, vars),
      body: renderNotificationTemplate(template, vars),
    };
  }

  if (stage === 'nudge') {
    const title =
      nagLevel === 'drama'
        ? 'Лисичка уже смотрит на часы ⏰'
        : 'Не забудь про FoxyEng сегодня 🦊';
    const template = hasWeakTopic
      ? 'Тема «{weakTopic}» всё ещё ждёт повтора ({dueCount} шт.). Стрик {streak} дн. под угрозой!'
      : hasStreak
        ? 'Стрик {streak} дн. сам себя не спасёт — осталось сделать быструю сессию ({dueCount} к повтору).'
        : 'Успей пройти быструю сессию до вечера — к повтору {dueCount} карточек.';
    return {
      title: renderNotificationTemplate(title, vars),
      body: renderNotificationTemplate(template, vars),
    };
  }

  // stage === 'final'
  if (nagLevel === 'drama') {
    const title = hasStreak
      ? 'Последний шанс спасти стрик {streak} дн.! 🚨🦊'
      : 'Лисичка грустит без тебя… 🥺🦊';
    const template = hasWeakTopic
      ? 'До полуночи совсем немного! Закрой «{weakTopic}» за 3 минуты — иначе стрик {streak} дн. сгорит.'
      : hasStreak
        ? 'До конца дня меньше двух часов! Быстрая сессия на 3 минуты спасёт стрик {streak} дн. ({dueCount} к повтору).'
        : 'Успей на быструю 3-минутную тренировку до сна — лисичка верит в тебя!';
    return {
      title: renderNotificationTemplate(title, vars),
      body: renderNotificationTemplate(template, vars),
    };
  }

  const title = hasStreak ? 'Стрик {streak} дн. скоро обнулится 🔥' : 'Последнее напоминание на сегодня 🦊';
  const template = hasWeakTopic
    ? 'Быстрый заход на «{weakTopic}» перед сном закроет цель дня ({dueCount} к повтору).'
    : 'Осталось немного до полуночи — пройди быструю сессию за 3 минуты.';
  return {
    title: renderNotificationTemplate(title, vars),
    body: renderNotificationTemplate(template, vars),
  };
}

/**
 * Чистый движок эскалации (зеркально используется в push-worker/).
 * Определяет, нужно ли отправлять пуш в текущий момент и какую ступень показать.
 */
export function computeNextEscalation(input: EscalationInput): EscalationDecision {
  if (input.completedToday) {
    return {
      shouldSend: false,
      reason: 'completed_today',
      stage: null,
      title: null,
      body: null,
      tag: null,
      badgeCount: 0,
    };
  }

  if (isInQuietHours(input.localMinutes, input.quietHoursStart, input.quietHoursEnd)) {
    return {
      shouldSend: false,
      reason: 'quiet_hours',
      stage: null,
      title: null,
      body: null,
      tag: null,
      badgeCount: Math.max(0, Math.round(input.dueCount)),
    };
  }

  const schedule = getEscalationSchedule(input.nagLevel, input.reminderTime);
  let activeSlot: ScheduledStageSlot | null = null;
  for (const slot of schedule) {
    if (input.localMinutes >= slot.minutes) {
      activeSlot = slot;
    }
  }

  if (!activeSlot) {
    return {
      shouldSend: false,
      reason: 'before_schedule',
      stage: null,
      title: null,
      body: null,
      tag: null,
      badgeCount: Math.max(0, Math.round(input.dueCount)),
    };
  }

  if (
    input.lastSentDate === input.localDate &&
    input.lastSentStage &&
    STAGE_ORDER[input.lastSentStage] >= STAGE_ORDER[activeSlot.stage]
  ) {
    return {
      shouldSend: false,
      reason: 'already_sent',
      stage: activeSlot.stage,
      title: null,
      body: null,
      tag: null,
      badgeCount: Math.max(1, Math.round(input.dueCount)),
    };
  }

  const copy = buildMessageCopy(input.nagLevel, activeSlot.stage, {
    streak: input.streak,
    dueCount: input.dueCount,
    weakTopic: input.weakTopic,
  });

  return {
    shouldSend: true,
    reason: 'due',
    stage: activeSlot.stage,
    title: copy.title,
    body: copy.body,
    tag: 'foxyeng-reminder',
    badgeCount: Math.max(1, Math.round(input.dueCount) || 1),
  };
}

/**
 * Живое превью пуша для экрана «Настройки».
 */
export function getNotificationPreview(
  nagLevel: NagLevel,
  reminderTime: string,
  vars: NotificationTemplateVars
): NotificationPreview {
  const schedule = getEscalationSchedule(nagLevel, reminderTime);
  const scheduleSummary = schedule.map((s) => s.timeLabel).join(' → ');
  const previewStage: EscalationStage =
    nagLevel === 'gentle' ? 'evening' : nagLevel === 'duolingo' ? 'nudge' : 'final';
  const copy = buildMessageCopy(nagLevel, previewStage, vars);
  const mascotMood =
    nagLevel === 'gentle' ? 'happy' : nagLevel === 'duolingo' ? 'thinking' : 'oops';

  return {
    stage: previewStage,
    title: copy.title,
    body: copy.body,
    scheduleSummary,
    mascotMood,
  };
}
