import { formatLocalDate } from '../db/database';
import type { NagLevel } from '../notifications/escalation';
import { getTelegramInitData, isTelegramMiniApp } from './telegramService';

export interface TelegramBotEnvSource {
  VITE_TG_BOT_API_URL?: string;
}

export interface TelegramBotSyncPayload {
  tzOffsetMinutes: number;
  completedDate: string | null;
  streak: number;
  dueCount: number;
  weakTopic: string | null;
  nagLevel: NagLevel;
  reminderTime: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  botNotificationsEnabled: boolean;
}

export interface BuildTelegramBotSyncPayloadInput {
  completedToday: boolean;
  streak: number;
  dueCount: number;
  weakTopic?: string | null;
  nagLevel: NagLevel;
  reminderTime: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  botNotificationsEnabled: boolean;
  now?: Date;
}

function readDefaultBotEnv(): TelegramBotEnvSource {
  const env = (import.meta as ImportMeta & { env?: TelegramBotEnvSource }).env;
  return {
    VITE_TG_BOT_API_URL: env?.VITE_TG_BOT_API_URL,
  };
}

/**
 * Возвращает базовый URL Telegram Bot Worker из VITE_TG_BOT_API_URL (без завершающего `/`).
 */
export function getTelegramBotApiUrl(envOverride?: TelegramBotEnvSource): string {
  const source = envOverride ?? readDefaultEnvSafe();
  const raw = typeof source.VITE_TG_BOT_API_URL === 'string' ? source.VITE_TG_BOT_API_URL.trim() : '';
  return raw.replace(/\/+$/, '');
}

function readDefaultEnvSafe(): TelegramBotEnvSource {
  return readDefaultBotEnv();
}

export function isTelegramBotConfigured(envOverride?: TelegramBotEnvSource): boolean {
  return getTelegramBotApiUrl(envOverride).length > 0;
}

export function buildTelegramBotSyncPayload(
  input: BuildTelegramBotSyncPayloadInput
): TelegramBotSyncPayload {
  const now = input.now ?? new Date();
  const localToday = formatLocalDate(now);
  const weakTopic = input.weakTopic?.trim() ? input.weakTopic.trim() : null;

  return {
    tzOffsetMinutes: now.getTimezoneOffset(),
    completedDate: input.completedToday ? localToday : null,
    streak: Math.max(0, Math.round(input.streak)),
    dueCount: Math.max(0, Math.round(input.dueCount)),
    weakTopic,
    nagLevel: input.nagLevel,
    reminderTime: input.reminderTime,
    quietHoursStart: input.quietHoursStart,
    quietHoursEnd: input.quietHoursEnd,
    botNotificationsEnabled: Boolean(input.botNotificationsEnabled),
  };
}

/**
 * Тихо синхронизирует прогресс и расписание напоминаний с Telegram-ботом.
 * Работает только внутри Telegram Mini App при заданном VITE_TG_BOT_API_URL.
 */
export async function syncTelegramBotStatus(
  payload: TelegramBotSyncPayload,
  envOverride?: TelegramBotEnvSource
): Promise<boolean> {
  if (!isTelegramMiniApp()) {
    return false;
  }
  const initData = getTelegramInitData();
  const apiUrl = getTelegramBotApiUrl(envOverride);
  if (!initData || !apiUrl) {
    return false;
  }

  try {
    const response = await fetch(`${apiUrl}/api/tg/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
      body: JSON.stringify(payload),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Отправляет тестовое напоминание в чат с ботом.
 */
export async function sendTelegramTestReminder(
  envOverride?: TelegramBotEnvSource
): Promise<{ ok: boolean; error?: string }> {
  if (!isTelegramMiniApp()) {
    return { ok: false, error: 'Доступно только при открытии внутри Telegram.' };
  }
  const initData = getTelegramInitData();
  const apiUrl = getTelegramBotApiUrl(envOverride);
  if (!initData || !apiUrl) {
    return { ok: false, error: 'Бот-сервер не подключён в этой сборке.' };
  }

  try {
    const response = await fetch(`${apiUrl}/api/tg/test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': initData,
      },
      body: JSON.stringify({}),
    });
    if (!response.ok) {
      let message = `Ошибка бота (${response.status}).`;
      try {
        const parsed = (await response.json()) as { error?: string };
        if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
          message = parsed.error.trim();
        }
      } catch {
        // Fallback to status error
      }
      return { ok: false, error: message };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Нет связи с сервером бота (офлайн?).' };
  }
}
