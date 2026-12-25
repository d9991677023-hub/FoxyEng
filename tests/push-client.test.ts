import { describe, expect, it } from 'vitest';
import { hapticsService } from '../src/core/feedback/hapticsService';
import { generateDailyReminderIcs } from '../src/core/notifications/icsCalendar';
import {
  buildPushSyncPayload,
  getPushCapability,
  urlBase64ToUint8Array,
} from '../src/core/notifications/pushClient';
import { getPushConfig, isPushBackendConfigured } from '../src/core/notifications/pushConfig';

const CONFIGURED_ENV = {
  VITE_PUSH_SERVER_URL: 'https://foxyeng-push.example.workers.dev///',
  VITE_VAPID_PUBLIC_KEY: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
};

const IOS_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const CHROME_DESKTOP_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

describe('pushConfig and getPushCapability diagnostics', () => {
  it('trims trailing slashes from VITE_PUSH_SERVER_URL and detects configured state', () => {
    const cfg = getPushConfig(CONFIGURED_ENV);
    expect(cfg.pushServerUrl).toBe('https://foxyeng-push.example.workers.dev');
    expect(cfg.vapidPublicKey).toBe(CONFIGURED_ENV.VITE_VAPID_PUBLIC_KEY);
    expect(isPushBackendConfigured(CONFIGURED_ENV)).toBe(true);

    expect(isPushBackendConfigured({ VITE_PUSH_SERVER_URL: '', VITE_VAPID_PUBLIC_KEY: '' })).toBe(
      false
    );
    expect(
      isPushBackendConfigured({
        VITE_PUSH_SERVER_URL: 'https://push.example.com',
        VITE_VAPID_PUBLIC_KEY: '',
      })
    ).toBe(false);
  });

  it('returns unconfigured when build-time push variables are missing', () => {
    const cap = getPushCapability({
      env: {
        envOverride: { VITE_PUSH_SERVER_URL: '', VITE_VAPID_PUBLIC_KEY: '' },
        userAgent: CHROME_DESKTOP_UA,
        isStandalone: true,
        hasServiceWorker: true,
        hasPushManager: true,
        hasNotification: true,
        notificationPermission: 'default',
      },
    });
    expect(cap).toBe('unconfigured');
  });

  it('distinguishes iOS browser (ios_needs_install) vs iOS standalone PWA (ready / subscribed)', () => {
    // iOS Safari в обычной вкладке (даже без Notification/PushManager) должен вернуть ios_needs_install
    const iosBrowser = getPushCapability({
      env: {
        envOverride: CONFIGURED_ENV,
        userAgent: IOS_SAFARI_UA,
        maxTouchPoints: 5,
        isStandalone: false,
        hasServiceWorker: true,
        hasPushManager: false,
        hasNotification: false,
      },
    });
    expect(iosBrowser).toBe('ios_needs_install');

    // iOS PWA с экрана «Домой» (standalone) с поддержкой Push -> ready
    const iosStandaloneReady = getPushCapability({
      isSubscribed: false,
      env: {
        envOverride: CONFIGURED_ENV,
        userAgent: IOS_SAFARI_UA,
        maxTouchPoints: 5,
        isStandalone: true,
        hasServiceWorker: true,
        hasPushManager: true,
        hasNotification: true,
        notificationPermission: 'default',
      },
    });
    expect(iosStandaloneReady).toBe('ready');

    // iOS PWA с активной подпиской -> subscribed
    const iosStandaloneSubscribed = getPushCapability({
      isSubscribed: true,
      env: {
        envOverride: CONFIGURED_ENV,
        userAgent: IOS_SAFARI_UA,
        maxTouchPoints: 5,
        isStandalone: true,
        hasServiceWorker: true,
        hasPushManager: true,
        hasNotification: true,
        notificationPermission: 'granted',
      },
    });
    expect(iosStandaloneSubscribed).toBe('subscribed');
  });

  it('handles unsupported browsers and denied OS permissions', () => {
    const unsupported = getPushCapability({
      env: {
        envOverride: CONFIGURED_ENV,
        userAgent: CHROME_DESKTOP_UA,
        isStandalone: false,
        hasServiceWorker: true,
        hasPushManager: false,
        hasNotification: true,
      },
    });
    expect(unsupported).toBe('unsupported');

    const denied = getPushCapability({
      isSubscribed: true,
      env: {
        envOverride: CONFIGURED_ENV,
        userAgent: CHROME_DESKTOP_UA,
        isStandalone: false,
        hasServiceWorker: true,
        hasPushManager: true,
        hasNotification: true,
        notificationPermission: 'denied',
      },
    });
    expect(denied).toBe('denied');
  });
});

describe('urlBase64ToUint8Array and buildPushSyncPayload', () => {
  it('converts Base64URL VAPID key (with - and _ and without padding) into exact Uint8Array bytes', () => {
    // Base64URL for bytes [0xfb, 0xff, 0xbf, 0x00, 0x41] -> standard base64 "+/+/" + "AEE=" -> url "-_-_AEE"
    const decoded = urlBase64ToUint8Array('-_-_AEE');
    expect(decoded).toBeInstanceOf(Uint8Array);
    expect(Array.from(decoded)).toEqual([0xfb, 0xff, 0xbf, 0x00, 0x41]);

    // Standard 65-byte uncompressed P-256 VAPID public key starts with 0x04
    const vapidBytes = urlBase64ToUint8Array(CONFIGURED_ENV.VITE_VAPID_PUBLIC_KEY);
    expect(vapidBytes.length).toBe(65);
    expect(vapidBytes[0]).toBe(0x04);
  });

  it('builds sync payload with local YYYY-MM-DD date (no UTC drift) and weakTopic', () => {
    // Локальное время 00:15 (в положительных часовых поясах UTC-дата была бы вчерашней)
    const localDateObj = new Date(2026, 11, 25, 0, 15, 0);
    const completedPayload = buildPushSyncPayload({
      clientId: 'device-uuid-123',
      completedToday: true,
      streak: 7,
      dueCount: 4,
      weakTopic: '  Past Simple vs Present Perfect  ',
      nagLevel: 'duolingo',
      reminderTime: '19:30',
      quietHoursStart: '23:00',
      quietHoursEnd: '08:30',
      now: localDateObj,
    });

    expect(completedPayload.completedDate).toBe('2026-12-25');
    expect(completedPayload.tzOffsetMinutes).toBe(localDateObj.getTimezoneOffset());
    expect(completedPayload.weakTopic).toBe('Past Simple vs Present Perfect');
    expect(completedPayload.streak).toBe(7);
    expect(completedPayload.dueCount).toBe(4);
    expect(completedPayload.nagLevel).toBe('duolingo');

    const incompletePayload = buildPushSyncPayload({
      clientId: 'device-uuid-123',
      completedToday: false,
      streak: 3,
      dueCount: 12,
      weakTopic: '   ',
      nagLevel: 'drama',
      reminderTime: '20:00',
      quietHoursStart: '23:00',
      quietHoursEnd: '08:30',
      now: localDateObj,
    });

    expect(incompletePayload.completedDate).toBeNull();
    expect(incompletePayload.weakTopic).toBeNull();
  });

  it('generates valid daily .ics calendar fallback and safely runs hapticsService in Node', () => {
    const ics = generateDailyReminderIcs({
      reminderTime: '19:45',
      now: new Date(2026, 11, 25, 10, 0, 0),
    });
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('DTSTART:20261225T194500\r\n');
    expect(ics).toContain('RRULE:FREQ=DAILY\r\n');
    expect(ics).toContain('BEGIN:VALARM\r\n');
    expect(ics).toContain('END:VCALENDAR\r\n');

    expect(() => hapticsService.trigger('success')).not.toThrow();
    expect(() => hapticsService.testFeedback()).not.toThrow();
  });

  it('triggers iOS 17.4+ Taptic Engine via hidden <input type="checkbox" switch> label click when vibrate is absent', () => {
    const origNavigator = globalThis.navigator;
    const origDocument = globalThis.document;

    let switchAttrSet = false;
    let inputType = '';
    let labelClicks = 0;

    const fakeInput = {
      type: '',
      id: '',
      tabIndex: 0,
      setAttribute(name: string) {
        if (name === 'switch') switchAttrSet = true;
      },
    };
    const fakeLabel = {
      htmlFor: '',
      isConnected: true,
      setAttribute() {},
      click() {
        labelClicks += 1;
      },
    };
    const fakeDiv = {
      style: { cssText: '' },
      setAttribute() {},
      appendChild(child: unknown) {
        if (child === fakeInput) {
          inputType = fakeInput.type;
        }
      },
    };

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { userAgent: IOS_SAFARI_UA, maxTouchPoints: 5 },
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        body: { appendChild() {} },
        getElementById: () => null,
        createElement: (tag: string) => {
          if (tag === 'input') return fakeInput;
          if (tag === 'label') return fakeLabel;
          return fakeDiv;
        },
      },
    });

    try {
      hapticsService.configure({ hapticsEnabled: true, uiSoundsEnabled: false });
      expect(hapticsService.isIosTapticSupported()).toBe(true);
      expect(hapticsService.isHapticsSupported()).toBe(true);

      hapticsService.trigger('tap');
      expect(inputType).toBe('checkbox');
      expect(switchAttrSet).toBe(true);
      expect(fakeLabel.htmlFor).toBe(fakeInput.id);
      expect(labelClicks).toBe(1);

      hapticsService.configure({ hapticsEnabled: false });
      hapticsService.trigger('success');
      expect(labelClicks).toBe(1);
    } finally {
      hapticsService.configure({ hapticsEnabled: true, uiSoundsEnabled: true });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: origNavigator,
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: origDocument,
      });
    }
  });
});
