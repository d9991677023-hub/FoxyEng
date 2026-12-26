import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, saveAppSettings, type ReviewLogEntry } from '../src/core/db/database';
import { hapticsService } from '../src/core/feedback/hapticsService';
import {
  CLOUD_BACKUP_META_KEY,
  MAX_CLOUD_BACKUP_BYTES_PER_CHUNK,
  getTelegramCloudBackupMeta,
  getUtf8ByteLength,
  restoreBackupFromTelegramCloud,
  saveBackupToTelegramCloud,
  splitIntoUtf8Chunks,
} from '../src/core/telegram/cloudBackup';
import {
  isTelegramMiniApp,
  type TelegramCloudStorage,
  type TelegramWebApp,
} from '../src/core/telegram/telegramService';

const IOS_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

async function clearAllTables(): Promise<void> {
  await db.transaction(
    'rw',
    db.cards,
    db.reviewLogs,
    db.settings,
    db.dailyStats,
    db.writingEntries,
    async () => {
      await db.cards.clear();
      await db.reviewLogs.clear();
      await db.settings.clear();
      await db.dailyStats.clear();
      await db.writingEntries.clear();
    }
  );
}

function createStrictMockCloudStorage(): {
  storage: TelegramCloudStorage;
  store: Map<string, string>;
} {
  const store = new Map<string, string>();
  const assertLimit = (key: string, value: string) => {
    const keyBytes = Buffer.byteLength(key, 'utf8');
    const valBytes = Buffer.byteLength(value, 'utf8');
    if (keyBytes > 128) {
      throw new Error(`Key "${key}" exceeds 128 bytes (${keyBytes})`);
    }
    if (valBytes > 4096) {
      throw new Error(`Value for "${key}" exceeds Telegram 4096-byte limit (${valBytes} bytes)`);
    }
  };

  const storage: TelegramCloudStorage = {
    setItem(key, value, callback) {
      try {
        assertLimit(key, value);
        store.set(key, value);
        callback?.(null, true);
      } catch (err) {
        callback?.(err instanceof Error ? err.message : 'setItem failed', false);
      }
    },
    getItem(key, callback) {
      callback(null, store.get(key) ?? '');
    },
    getItems(keys, callback) {
      const out: Record<string, string> = {};
      for (const key of keys) {
        out[key] = store.get(key) ?? '';
      }
      callback(null, out);
    },
    removeItem(key, callback) {
      store.delete(key);
      callback?.(null, true);
    },
    removeItems(keys, callback) {
      for (const key of keys) {
        store.delete(key);
      }
      callback?.(null, true);
    },
    getKeys(callback) {
      callback(null, [...store.keys()]);
    },
  };

  return { storage, store };
}

describe('Telegram Mini App adapter & haptics priority chain', () => {
  const origWindow = globalThis.window;
  const origNavigator = globalThis.navigator;
  const origDocument = globalThis.document;

  afterEach(() => {
    hapticsService.configure({ hapticsEnabled: true, uiSoundsEnabled: true });
    Object.defineProperty(globalThis, 'window', { configurable: true, value: origWindow });
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: origNavigator });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: origDocument });
  });

  it('detects isTelegramMiniApp() only when non-empty initData is present', () => {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
    expect(isTelegramMiniApp()).toBe(false);

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { Telegram: { WebApp: { initData: '' } } },
    });
    expect(isTelegramMiniApp()).toBe(false);

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { Telegram: { WebApp: { initData: '   ' } } },
    });
    expect(isTelegramMiniApp()).toBe(false);

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { Telegram: { WebApp: { initData: 'query_id=AA&user=%7B%22id%22%3A1%7D&hash=abc' } } },
    });
    expect(isTelegramMiniApp()).toBe(true);
  });

  it('prioritizes Telegram.WebApp.HapticFeedback over navigator.vibrate and iOS switch', () => {
    const impactOccurred = vi.fn();
    const notificationOccurred = vi.fn();
    const vibrateMock = vi.fn();

    const mockWebApp: TelegramWebApp = {
      initData: 'auth_date=1700000000&hash=deadbeef',
      HapticFeedback: {
        impactOccurred,
        notificationOccurred,
      },
    };

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { Telegram: { WebApp: mockWebApp } },
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { vibrate: vibrateMock, userAgent: IOS_SAFARI_UA, maxTouchPoints: 5 },
    });

    hapticsService.configure({ hapticsEnabled: true, uiSoundsEnabled: false });
    hapticsService.trigger('tap');
    hapticsService.trigger('success');
    hapticsService.trigger('error');
    hapticsService.trigger('warning');
    hapticsService.trigger('celebrate');

    expect(impactOccurred).toHaveBeenCalledWith('light');
    expect(notificationOccurred).toHaveBeenNthCalledWith(1, 'success');
    expect(notificationOccurred).toHaveBeenNthCalledWith(2, 'error');
    expect(notificationOccurred).toHaveBeenNthCalledWith(3, 'warning');
    expect(notificationOccurred).toHaveBeenNthCalledWith(4, 'success');
    expect(vibrateMock).not.toHaveBeenCalled();
  });

  it('falls back to navigator.vibrate and iOS switch outside Telegram', () => {
    const vibrateMock = vi.fn();

    // Outside Telegram (initData is empty) with navigator.vibrate -> uses vibrate
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { Telegram: { WebApp: { initData: '' } } },
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { vibrate: vibrateMock, userAgent: 'Mozilla/5.0 Android' },
    });

    hapticsService.configure({ hapticsEnabled: true, uiSoundsEnabled: false });
    hapticsService.trigger('warning');
    expect(vibrateMock).toHaveBeenCalledTimes(1);

    // Outside Telegram without vibrate on iOS -> uses checkbox switch fallback
    let switchClicks = 0;
    const fakeInput = { type: '', id: '', tabIndex: 0, setAttribute() {} };
    const fakeLabel = {
      htmlFor: '',
      isConnected: true,
      setAttribute() {},
      click() {
        switchClicks += 1;
      },
    };
    const fakeDiv = { style: { cssText: '' }, setAttribute() {}, appendChild() {} };

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { userAgent: IOS_SAFARI_UA, maxTouchPoints: 5 },
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        body: { appendChild() {} },
        getElementById: () => null,
        createElement: (tag: string) =>
          tag === 'input' ? fakeInput : tag === 'label' ? fakeLabel : fakeDiv,
      },
    });

    hapticsService.trigger('tap');
    expect(switchClicks).toBe(1);
  });
});

describe('Telegram CloudStorage chunked backup (cloudBackup.ts)', () => {
  beforeEach(async () => {
    await clearAllTables();
  });

  it('splits multi-byte UTF-8 text (Cyrillic + emoji) into chunks <= 3000 bytes without breaking surrogate pairs', () => {
    const text = 'Привет 🦊 Привет 🦊 '.repeat(350);
    const chunks = splitIntoUtf8Chunks(text, MAX_CLOUD_BACKUP_BYTES_PER_CHUNK);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(getUtf8ByteLength(chunk)).toBeLessThanOrEqual(MAX_CLOUD_BACKUP_BYTES_PER_CHUNK);
      // Re-encoding and decoding confirms no broken UTF-16 surrogates
      expect(Buffer.from(chunk, 'utf8').toString('utf8')).toBe(chunk);
    }
    expect(chunks.join('')).toBe(text);
  });

  it('round-trips a ~10 KB backup through strict 4096-byte CloudStorage and cleans up stale tail chunks on shrink', async () => {
    const { storage, store } = createStrictMockCloudStorage();

    // Seed ~10 KB of realistic review logs + settings (including API key that must stay stripped)
    const logs: ReviewLogEntry[] = Array.from({ length: 65 }, (_, i) => ({
      cardId: `grammar:past-simple-vs-present-perfect-${i}`,
      entityType: 'grammar',
      entityId: `node-${i}`,
      drillId: `drill-long-identifier-пример-кириллицы-${i}`,
      isCorrect: i % 3 !== 0,
      usedHint: i % 4 === 0,
      isRetry: false,
      rating: (i % 4) + 1,
      reviewedAt: `2026-12-25T10:${String(i % 60).padStart(2, '0')}:00.000Z`,
    }));
    await db.reviewLogs.bulkAdd(logs);
    await saveAppSettings({
      theme: 'dark',
      dailyGoal: 15,
      notifications: {
        pushEnabled: false,
        pushClientId: 'local-device-id-never-uploaded',
        pushPromptDismissed: true,
        botNotificationsEnabled: false,
        nagLevel: 'drama',
        reminderTime: '20:30',
        quietHoursStart: '23:00',
        quietHoursEnd: '08:00',
      },
      llm: {
        provider: 'openai',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        apiKey: 'sk-secret-must-not-be-in-cloud',
      },
    });

    const largeMeta = await saveBackupToTelegramCloud({
      storage,
      now: new Date('2026-12-26T09:00:00.000Z'),
    });
    expect(largeMeta.chunks).toBeGreaterThanOrEqual(4);
    expect(store.get(CLOUD_BACKUP_META_KEY)).toBeTruthy();

    // Verify no secret leaked into CloudStorage chunks and every key respects 4096 bytes
    for (const [k, v] of store.entries()) {
      expect(Buffer.byteLength(v, 'utf8')).toBeLessThanOrEqual(4096);
      expect(v).not.toContain('sk-secret-must-not-be-in-cloud');
      expect(v).not.toContain('local-device-id-never-uploaded');
      if (k.startsWith('foxy_bk_') && k !== CLOUD_BACKUP_META_KEY) {
        expect(Buffer.byteLength(v, 'utf8')).toBeLessThanOrEqual(MAX_CLOUD_BACKUP_BYTES_PER_CHUNK);
      }
    }

    // Wipe DB and restore from CloudStorage
    await clearAllTables();
    const restored = await restoreBackupFromTelegramCloud({ storage });
    expect(restored.summary.reviewLogsCount).toBe(65);
    expect((await db.settings.get('botNotificationsEnabled'))?.value).toBe('false');
    expect((await db.settings.get('nagLevel'))?.value).toBe('drama');

    // Now shrink the database to almost empty and overwrite CloudStorage -> stale tail chunks must be deleted
    await clearAllTables();
    await saveAppSettings({ theme: 'light' });
    const smallMeta = await saveBackupToTelegramCloud({
      storage,
      now: new Date('2026-12-26T10:00:00.000Z'),
    });
    expect(smallMeta.chunks).toBeLessThan(largeMeta.chunks);

    const fetchedMeta = await getTelegramCloudBackupMeta(storage);
    expect(fetchedMeta?.chunks).toBe(smallMeta.chunks);
    for (let i = smallMeta.chunks; i < largeMeta.chunks; i += 1) {
      expect(store.has(`foxy_bk_${i}`)).toBe(false);
    }
  });
});
