import { parseTimeToMinutes } from './escalation';

export interface IcsReminderOptions {
  reminderTime: string; // HH:MM
  title?: string;
  description?: string;
  now?: Date;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function formatFloatingLocal(date: Date, hours: number, minutes: number): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(hours)}${pad2(minutes)}00`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/**
 * Генерирует ежедневное напоминание в формате iCalendar (.ics, RFC 5545)
 * как полностью офлайн-фоллбэк для iOS / Android / macOS Календаря.
 */
export function generateDailyReminderIcs(options: IcsReminderOptions): string {
  const now = options.now ?? new Date();
  const totalMinutes = parseTimeToMinutes(options.reminderTime, 19 * 60 + 30);
  const startHours = Math.floor(totalMinutes / 60);
  const startMinutes = totalMinutes % 60;

  const endTotal = Math.min(23 * 60 + 59, totalMinutes + 10);
  const endHours = Math.floor(endTotal / 60);
  const endMinutes = endTotal % 60;

  const summary = escapeIcsText(options.title?.trim() || 'FoxyEng — 5 минут английского 🦊');
  const description = escapeIcsText(
    options.description?.trim() ||
      'Ежедневная тренировка грамматики, времён и диалогов в FoxyEng, чтобы сохранить стрик.'
  );

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FoxyEng//Daily Reminder//RU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:foxyeng-daily-reminder-${startHours}${pad2(startMinutes)}@foxyeng.app`,
    `DTSTAMP:${formatUtcStamp(now)}`,
    `DTSTART:${formatFloatingLocal(now, startHours, startMinutes)}`,
    `DTEND:${formatFloatingLocal(now, endHours, endMinutes)}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

export function triggerIcsDownload(icsContent: string, filename = 'foxyeng-reminder.ics'): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
