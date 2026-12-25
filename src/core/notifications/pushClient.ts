import { formatLocalDate } from '../db/database';
import type { NagLevel } from './escalation';
import { getPushConfig, isPushBackendConfigured, type PushEnvSource } from './pushConfig';

export type PushCapability =
  | 'unconfigured'
  | 'ios_needs_install'
  | 'unsupported'
  | 'denied'
  | 'ready'
  | 'subscribed';

export interface PushCapabilityEnv {
  envOverride?: PushEnvSource;
  userAgent?: string;
  maxTouchPoints?: number;
  isStandalone?: boolean;
  hasServiceWorker?: boolean;
  hasPushManager?: boolean;
  hasNotification?: boolean;
  notificationPermission?: NotificationPermission;
}

export interface PushSyncPayload {
  clientId: string;
  tzOffsetMinutes: number;
  completedDate: string | null; // локальная дата YYYY-MM-DD, когда цель выполнена
  streak: number;
  dueCount: number;
  weakTopic: string | null;
  nagLevel: NagLevel;
  reminderTime: string;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export interface BuildPushSyncPayloadInput {
  clientId: string;
  completedToday: boolean;
  streak: number;
  dueCount: number;
  weakTopic?: string | null;
  nagLevel: NagLevel;
  reminderTime: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  now?: Date;
}

export interface EnableWebPushResult {
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  reason?: 'unconfigured' | 'unsupported' | 'denied' | 'dismissed' | 'subscribe_failed' | 'server_error';
  error?: string;
}

interface BadgingNavigator {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
  standalone?: boolean;
}

function isIosUserAgent(userAgent: string, maxTouchPoints = 0): boolean {
  return (
    /iPad|iPhone|iPod/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  );
}

function detectBrowserStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const nav = navigator as Navigator & BadgingNavigator;
  return (
    Boolean(nav.standalone) ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches)
  );
}

/**
 * Преобразует публичный VAPID-ключ из Base64URL в Uint8Array для PushManager.subscribe().
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const cleaned = base64String.trim();
  const padding = '='.repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, '+').replace(/_/g, '/');

  let binary: string;
  if (typeof atob === 'function') {
    binary = atob(base64);
  } else {
    binary = Buffer.from(base64, 'base64').toString('binary');
  }

  const buffer = new ArrayBuffer(binary.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    output[i] = binary.charCodeAt(i);
  }
  return output;
}

/**
 * Диагностика доступности Web Push со строгими состояниями (архитектура «как в MAX Web»).
 */
export function getPushCapability(options?: {
  isSubscribed?: boolean;
  env?: PushCapabilityEnv;
}): PushCapability {
  const env = options?.env;

  if (!isPushBackendConfigured(env?.envOverride)) {
    return 'unconfigured';
  }

  const hasBrowserGlobals = typeof window !== 'undefined' && typeof navigator !== 'undefined';
  const userAgent = env?.userAgent ?? (hasBrowserGlobals ? navigator.userAgent : '');
  const maxTouchPoints =
    env?.maxTouchPoints ?? (hasBrowserGlobals ? navigator.maxTouchPoints ?? 0 : 0);
  const isStandalone = env?.isStandalone ?? detectBrowserStandalone();

  // На iOS 16.4+ Web Push доступен только после установки PWA на экран «Домой» (standalone).
  if (isIosUserAgent(userAgent, maxTouchPoints) && !isStandalone) {
    return 'ios_needs_install';
  }

  const hasServiceWorker =
    env?.hasServiceWorker ?? (hasBrowserGlobals && 'serviceWorker' in navigator);
  const hasPushManager = env?.hasPushManager ?? (hasBrowserGlobals && 'PushManager' in window);
  const hasNotification = env?.hasNotification ?? (hasBrowserGlobals && 'Notification' in window);

  if (!hasServiceWorker || !hasPushManager || !hasNotification) {
    return 'unsupported';
  }

  const permission =
    env?.notificationPermission ?? (typeof Notification !== 'undefined' ? Notification.permission : 'default');

  if (permission === 'denied') {
    return 'denied';
  }

  if (options?.isSubscribed && permission === 'granted') {
    return 'subscribed';
  }

  return 'ready';
}

/**
 * Проверяет реальное наличие активной PushSubscription в Service Worker.
 */
export async function hasActivePushSubscription(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return false;
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.pushManager) return false;
    const subscription = await registration.pushManager.getSubscription();
    return Boolean(subscription);
  } catch {
    return false;
  }
}

export async function resolvePushCapability(envOverride?: PushEnvSource): Promise<PushCapability> {
  const base = getPushCapability({ isSubscribed: false, env: { envOverride } });
  if (base !== 'ready') {
    return base;
  }
  const subscribed = await hasActivePushSubscription();
  return getPushCapability({ isSubscribed: subscribed, env: { envOverride } });
}

/**
 * Генерирует уникальный локальный идентификатор устройства (не попадает в JSON-бэкап).
 */
export function generatePushClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const randomPart = () => Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
  return `foxy-${randomPart()}-${randomPart()}-${Date.now().toString(16)}`;
}

/**
 * Формирует payload для /api/sync и /api/subscribe с локальной датой YYYY-MM-DD (без сдвига UTC).
 */
export function buildPushSyncPayload(input: BuildPushSyncPayloadInput): PushSyncPayload {
  const now = input.now ?? new Date();
  const localToday = formatLocalDate(now);
  const weakTopic = input.weakTopic?.trim() ? input.weakTopic.trim() : null;

  return {
    clientId: input.clientId,
    tzOffsetMinutes: now.getTimezoneOffset(),
    completedDate: input.completedToday ? localToday : null,
    streak: Math.max(0, Math.round(input.streak)),
    dueCount: Math.max(0, Math.round(input.dueCount)),
    weakTopic,
    nagLevel: input.nagLevel,
    reminderTime: input.reminderTime,
    quietHoursStart: input.quietHoursStart,
    quietHoursEnd: input.quietHoursEnd,
  };
}

export async function clearAppBadgeSafely(): Promise<void> {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & BadgingNavigator;
  if (typeof nav.clearAppBadge !== 'function') return;
  try {
    await nav.clearAppBadge();
  } catch {
    // Ignore unsupported / denied badge API
  }
}

export async function setAppBadgeSafely(count: number): Promise<void> {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & BadgingNavigator;
  try {
    if (count <= 0) {
      if (typeof nav.clearAppBadge === 'function') {
        await nav.clearAppBadge();
      }
      return;
    }
    if (typeof nav.setAppBadge === 'function') {
      await nav.setAppBadge(Math.round(count));
    }
  } catch {
    // Ignore unsupported / denied badge API
  }
}

/**
 * Двойной контур включения Web Push:
 * 1. Вызывается строго в обработчике пользовательского клика/тапа;
 * 2. Без предварительных await синхронно вызывает Notification.requestPermission();
 * 3. При 'granted' оформляет PushSubscription с VAPID-ключом из переменных сборки;
 * 4. Отправляет подписку и профиль напоминаний на POST {pushServerUrl}/api/subscribe.
 */
export async function enableWebPush(
  profile: PushSyncPayload,
  envOverride?: PushEnvSource
): Promise<EnableWebPushResult> {
  const config = getPushConfig(envOverride);
  if (!config.pushServerUrl || !config.vapidPublicKey) {
    return {
      ok: false,
      permission: 'unsupported',
      reason: 'unconfigured',
      error: 'Push-сервер не настроен в текущей сборке.',
    };
  }

  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return {
      ok: false,
      permission: 'unsupported',
      reason: 'unsupported',
      error: 'Браузер не поддерживает Web Push уведомления.',
    };
  }

  // КРИТИЧНО ДЛЯ iOS 16.4+: запрос разрешения запускается синхронно до любых await!
  let permission: NotificationPermission;
  try {
    permission =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
  } catch {
    return {
      ok: false,
      permission: 'denied',
      reason: 'denied',
      error: 'Не удалось запросить разрешение на уведомления.',
    };
  }

  if (permission === 'denied') {
    return {
      ok: false,
      permission,
      reason: 'denied',
      error: 'Уведомления заблокированы в настройках системы.',
    };
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      reason: 'dismissed',
      error: 'Разрешение на уведомления не было выдано.',
    };
  }

  let subscription: PushSubscription;
  try {
    const registration = await navigator.serviceWorker.ready;
    const existing = await registration.pushManager.getSubscription();
    subscription =
      existing ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.vapidPublicKey),
      }));
  } catch (err) {
    return {
      ok: false,
      permission,
      reason: 'subscribe_failed',
      error:
        err instanceof Error
          ? `Не удалось оформить подписку устройства: ${err.message}`
          : 'Не удалось оформить подписку устройства.',
    };
  }

  try {
    const response = await fetch(`${config.pushServerUrl}/api/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...profile,
        subscription: subscription.toJSON(),
      }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      return {
        ok: false,
        permission,
        reason: 'server_error',
        error: text || `Сервер уведомлений ответил ${response.status}.`,
      };
    }

    return { ok: true, permission };
  } catch {
    return {
      ok: false,
      permission,
      reason: 'server_error',
      error: 'Нет связи с сервером уведомлений. Проверь интернет и попробуй снова.',
    };
  }
}

/**
 * Отключает Web Push на текущем устройстве и удаляет подписку на сервере (best-effort в офлайне).
 */
export async function disableWebPush(
  clientId: string,
  envOverride?: PushEnvSource
): Promise<void> {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager?.getSubscription();
      if (subscription) {
        await subscription.unsubscribe();
      }
    } catch {
      // Ignore browser unsubscribe errors
    }
  }

  await clearAppBadgeSafely();

  const config = getPushConfig(envOverride);
  if (!config.pushServerUrl || !clientId) {
    return;
  }

  try {
    await fetch(`${config.pushServerUrl}/api/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId }),
    });
  } catch {
    // Тихо игнорируем сетевые ошибки в офлайне
  }
}

/**
 * Тихая фоновая синхронизация состояния (стрик, цель дня, слабая тема, расписание).
 * Никогда не бросает ошибок в офлайне и сразу сбрасывает бейдж при выполнении цели дня.
 */
export async function syncPushState(
  payload: PushSyncPayload,
  envOverride?: PushEnvSource
): Promise<boolean> {
  if (payload.completedDate) {
    await clearAppBadgeSafely();
  }

  const config = getPushConfig(envOverride);
  if (!config.pushServerUrl || !config.vapidPublicKey || !payload.clientId) {
    return false;
  }

  try {
    const response = await fetch(`${config.pushServerUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Отправляет тестовый пуш на текущее устройство для проверки доставки на экран блокировки.
 */
export async function sendTestPush(
  clientId: string,
  envOverride?: PushEnvSource
): Promise<{ ok: boolean; error?: string }> {
  const config = getPushConfig(envOverride);
  if (!config.pushServerUrl || !clientId) {
    return { ok: false, error: 'Push-сервер не настроен или подписка не активна.' };
  }

  try {
    const response = await fetch(`${config.pushServerUrl}/api/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId }),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      return { ok: false, error: text || `Ошибка отправки (${response.status}).` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Не удалось связаться с сервером уведомлений (офлайн?).' };
  }
}
