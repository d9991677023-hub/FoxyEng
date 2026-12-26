/// <reference lib="webworker" />
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
};

interface FoxyPushPayload {
  title?: string;
  body?: string;
  tag?: string;
  badgeCount?: number;
  url?: string;
  stage?: string;
}

interface FoxyNotificationOptions extends NotificationOptions {
  renotify?: boolean;
}

interface BadgingNavigator {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
}

interface PushSubscriptionChangeEventLike extends ExtendableEvent {
  oldSubscription?: PushSubscription | null;
  newSubscription?: PushSubscription | null;
}

clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// Runtime-кэширование Telegram WebApp SDK (NetworkFirst с таймаутом 2с для мгновенного офлайна)
registerRoute(
  ({ url }) => url.origin === 'https://telegram.org' && url.pathname === '/js/telegram-web-app.js',
  new NetworkFirst({
    cacheName: 'foxyeng-tg-sdk-v1',
    networkTimeoutSeconds: 2,
    plugins: [
      new ExpirationPlugin({
        maxEntries: 2,
        maxAgeSeconds: 30 * 24 * 60 * 60,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

// Runtime-кэширование опциональных MP3-озвучек (отдельно от precache)
registerRoute(
  ({ url }) => /\/audio\/.*\.mp3$/i.test(url.pathname),
  new CacheFirst({
    cacheName: 'foxyeng-audio-v1',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 500,
        maxAgeSeconds: 90 * 24 * 60 * 60,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

// Отложенное обновление PWA по кнопке «Обновить» (registerType: 'prompt')
self.addEventListener('message', (event) => {
  const data = event.data as { type?: string } | null | undefined;
  if (data && data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

function parsePushPayload(data: PushMessageData | null): FoxyPushPayload {
  if (!data) {
    return {};
  }
  try {
    const parsed: unknown = data.json();
    if (parsed && typeof parsed === 'object') {
      return parsed as FoxyPushPayload;
    }
  } catch {
    // Fallback to raw text below
  }
  try {
    const text = data.text().trim();
    if (text) {
      return { body: text };
    }
  } catch {
    // Ignore unreadable payload
  }
  return {};
}

function resolveScopedUrl(rawUrl: string | undefined, scope: string): string {
  if (!rawUrl || !rawUrl.trim()) {
    return scope;
  }
  try {
    const resolved = new URL(rawUrl, scope);
    if (resolved.origin === new URL(scope).origin) {
      return resolved.href;
    }
  } catch {
    // Ignore invalid URL and fallback to scope
  }
  return scope;
}

async function updateBadgeSafely(badgeCount: number | undefined): Promise<void> {
  if (typeof badgeCount !== 'number' || !Number.isFinite(badgeCount)) {
    return;
  }
  const nav = self.navigator as WorkerNavigator & BadgingNavigator;
  try {
    if (badgeCount > 0 && typeof nav.setAppBadge === 'function') {
      await nav.setAppBadge(Math.round(badgeCount));
    } else if (badgeCount <= 0 && typeof nav.clearAppBadge === 'function') {
      await nav.clearAppBadge();
    }
  } catch {
    // App Badging API may be unavailable or denied
  }
}

self.addEventListener('push', (event) => {
  const payload = parsePushPayload(event.data);
  const scope = self.registration.scope;
  const icon = new URL('./icons/icon-192.png', scope).href;
  const targetUrl = resolveScopedUrl(payload.url, scope);

  const title =
    typeof payload.title === 'string' && payload.title.trim().length > 0
      ? payload.title.trim()
      : 'FoxyEng ждёт тебя 🦊';
  const body =
    typeof payload.body === 'string' && payload.body.trim().length > 0
      ? payload.body.trim()
      : '5 минут практики помогут сохранить стрик и закрепить грамматику.';
  const tag =
    typeof payload.tag === 'string' && payload.tag.trim().length > 0
      ? payload.tag.trim()
      : 'foxyeng-reminder';

  const options: FoxyNotificationOptions = {
    body,
    icon,
    badge: icon,
    tag,
    renotify: true,
    data: {
      url: targetUrl,
      stage: payload.stage ?? null,
    },
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      updateBadgeSafely(payload.badgeCount),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const scope = self.registration.scope;
  const rawData = event.notification.data as { url?: string } | null | undefined;
  const targetUrl = resolveScopedUrl(rawData?.url, scope);

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      const matchingClient = windowClients.find((client) => client.url.startsWith(scope));
      if (matchingClient) {
        await matchingClient.focus();
        return;
      }

      if (typeof self.clients.openWindow === 'function') {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});

// Тихая переподписка, если браузер или Apple APNs ротировал push-токен
self.addEventListener('pushsubscriptionchange', (rawEvent) => {
  const event = rawEvent as PushSubscriptionChangeEventLike;
  event.waitUntil(
    (async () => {
      try {
        const applicationServerKey = event.oldSubscription?.options?.applicationServerKey;
        if (!applicationServerKey) {
          return;
        }
        await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
      } catch {
        // Silent best-effort recovery; client sync will refresh on next launch
      }
    })()
  );
});
