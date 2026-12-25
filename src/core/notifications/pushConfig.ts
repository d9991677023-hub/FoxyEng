export interface PushConfig {
  pushServerUrl: string;
  vapidPublicKey: string;
}

export interface PushEnvSource {
  VITE_PUSH_SERVER_URL?: string;
  VITE_VAPID_PUBLIC_KEY?: string;
}

function readDefaultEnv(): PushEnvSource {
  const env = (import.meta as ImportMeta & { env?: PushEnvSource }).env;
  return {
    VITE_PUSH_SERVER_URL: env?.VITE_PUSH_SERVER_URL,
    VITE_VAPID_PUBLIC_KEY: env?.VITE_VAPID_PUBLIC_KEY,
  };
}

/**
 * Читает конфигурацию Web Push из переменных сборки (Vite / GitHub Actions).
 * Завершающие `/` у URL автоматически обрезаются.
 */
export function getPushConfig(envOverride?: PushEnvSource): PushConfig {
  const source = envOverride ?? readDefaultEnv();
  const rawUrl = typeof source.VITE_PUSH_SERVER_URL === 'string' ? source.VITE_PUSH_SERVER_URL.trim() : '';
  const rawKey = typeof source.VITE_VAPID_PUBLIC_KEY === 'string' ? source.VITE_VAPID_PUBLIC_KEY.trim() : '';

  const pushServerUrl = rawUrl.replace(/\/+$/, '');
  const vapidPublicKey = rawKey;

  return {
    pushServerUrl,
    vapidPublicKey,
  };
}

/**
 * Возвращает true, если в сборке заданы оба параметра: URL Push-воркера и публичный VAPID-ключ.
 */
export function isPushBackendConfigured(envOverride?: PushEnvSource): boolean {
  const config = getPushConfig(envOverride);
  return config.pushServerUrl.length > 0 && config.vapidPublicKey.length > 0;
}
