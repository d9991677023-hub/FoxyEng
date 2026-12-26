import {
  exportDatabaseBackup,
  importDatabaseBackup,
  type ImportSummary,
} from '../db/backup';
import {
  getTelegramWebApp,
  isTelegramMiniApp,
  type TelegramCloudStorage,
} from './telegramService';

export const CLOUD_BACKUP_META_KEY = 'foxy_bk_meta';
export const CLOUD_BACKUP_CHUNK_PREFIX = 'foxy_bk_';
export const MAX_CLOUD_BACKUP_BYTES_PER_CHUNK = 3000;
export const MAX_CLOUD_BACKUP_CHUNKS = 30;
export const CLOUD_BACKUP_VERSION = 1;

export interface CloudBackupMeta {
  chunks: number;
  updatedAt: string;
  version: number;
}

function utf8ByteLengthOfCodePoint(cp: number): number {
  if (cp <= 0x7f) return 1;
  if (cp <= 0x7ff) return 2;
  if (cp <= 0xffff) return 3;
  return 4;
}

export function getUtf8ByteLength(text: string): number {
  let bytes = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    bytes += utf8ByteLengthOfCodePoint(cp);
  }
  return bytes;
}

/**
 * Разбивает строку на фрагменты размером не более `maxBytes` байт в UTF-8,
 * не разрывая суррогатные пары (эмодзи и спецсимволы).
 */
export function splitIntoUtf8Chunks(
  text: string,
  maxBytes: number = MAX_CLOUD_BACKUP_BYTES_PER_CHUNK
): string[] {
  if (maxBytes < 4) {
    throw new Error('Максимальный размер чанка должен быть не меньше 4 байт.');
  }
  if (text.length === 0) {
    return [''];
  }

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    const chBytes = utf8ByteLengthOfCodePoint(cp);
    if (currentBytes + chBytes > maxBytes && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks;
}

function resolveCloudStorage(storageOverride?: TelegramCloudStorage): TelegramCloudStorage | null {
  if (storageOverride) {
    return storageOverride;
  }
  if (!isTelegramMiniApp()) {
    return null;
  }
  return getTelegramWebApp()?.CloudStorage ?? null;
}

export function isTelegramCloudStorageAvailable(storageOverride?: TelegramCloudStorage): boolean {
  return Boolean(resolveCloudStorage(storageOverride));
}

function cloudGetItem(storage: TelegramCloudStorage, key: string): Promise<string> {
  return new Promise((resolve, reject) => {
    storage.getItem(key, (error, value) => {
      if (error) {
        reject(new Error(error));
        return;
      }
      resolve(typeof value === 'string' ? value : '');
    });
  });
}

function cloudSetItem(storage: TelegramCloudStorage, key: string, value: string): Promise<void> {
  return new Promise((resolve, reject) => {
    storage.setItem(key, value, (error, success) => {
      if (error) {
        reject(new Error(error));
        return;
      }
      if (success === false) {
        reject(new Error(`Telegram CloudStorage не принял ключ ${key}.`));
        return;
      }
      resolve();
    });
  });
}

function cloudGetKeys(storage: TelegramCloudStorage): Promise<string[] | null> {
  if (typeof storage.getKeys !== 'function') {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    storage.getKeys!((error, keys) => {
      if (error) {
        reject(new Error(error));
        return;
      }
      resolve(Array.isArray(keys) ? keys : []);
    });
  });
}

function cloudRemoveKeys(storage: TelegramCloudStorage, keys: string[]): Promise<void> {
  if (keys.length === 0) {
    return Promise.resolve();
  }
  if (typeof storage.removeItems === 'function') {
    return new Promise((resolve, reject) => {
      storage.removeItems!(keys, (error) => {
        if (error) {
          reject(new Error(error));
          return;
        }
        resolve();
      });
    });
  }
  return Promise.all(
    keys.map(
      (key) =>
        new Promise<void>((resolve, reject) => {
          storage.removeItem(key, (error) => {
            if (error) {
              reject(new Error(error));
              return;
            }
            resolve();
          });
        })
    )
  ).then(() => undefined);
}

function parseCloudBackupMeta(raw: string): CloudBackupMeta | null {
  if (!raw.trim()) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<CloudBackupMeta>;
    if (
      parsed &&
      typeof parsed.chunks === 'number' &&
      Number.isInteger(parsed.chunks) &&
      parsed.chunks > 0 &&
      typeof parsed.updatedAt === 'string' &&
      parsed.updatedAt.length > 0 &&
      typeof parsed.version === 'number'
    ) {
      return {
        chunks: parsed.chunks,
        updatedAt: parsed.updatedAt,
        version: parsed.version,
      };
    }
  } catch {
    // Ignore malformed metadata
  }
  return null;
}

export async function getTelegramCloudBackupMeta(
  storageOverride?: TelegramCloudStorage
): Promise<CloudBackupMeta | null> {
  const storage = resolveCloudStorage(storageOverride);
  if (!storage) {
    return null;
  }
  try {
    const raw = await cloudGetItem(storage, CLOUD_BACKUP_META_KEY);
    return parseCloudBackupMeta(raw);
  } catch {
    return null;
  }
}

/**
 * Экспортирует JSON-бэкап (очищенный от API-ключей и pushClientId) и сохраняет его
 * в Telegram.WebApp.CloudStorage с разбиением на чанки <= 3000 UTF-8 байт.
 */
export async function saveBackupToTelegramCloud(options?: {
  storage?: TelegramCloudStorage;
  now?: Date;
}): Promise<CloudBackupMeta> {
  const storage = resolveCloudStorage(options?.storage);
  if (!storage) {
    throw new Error('Облако Telegram недоступно в текущем окружении.');
  }

  const now = options?.now ?? new Date();
  const { json, data } = await exportDatabaseBackup(now);
  const chunks = splitIntoUtf8Chunks(json, MAX_CLOUD_BACKUP_BYTES_PER_CHUNK);

  if (chunks.length > MAX_CLOUD_BACKUP_CHUNKS) {
    throw new Error(
      `Резервная копия слишком велика для облака Telegram (${chunks.length} фрагментов при лимите ${MAX_CLOUD_BACKUP_CHUNKS}). Используйте экспорт JSON-файла.`
    );
  }

  const prevMeta = await getTelegramCloudBackupMeta(storage);
  const existingKeys = await cloudGetKeys(storage).catch(() => null);

  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    if (chunk !== undefined) {
      await cloudSetItem(storage, `${CLOUD_BACKUP_CHUNK_PREFIX}${i}`, chunk);
    }
  }

  const meta: CloudBackupMeta = {
    chunks: chunks.length,
    updatedAt: data.exportedAt,
    version: CLOUD_BACKUP_VERSION,
  };
  await cloudSetItem(storage, CLOUD_BACKUP_META_KEY, JSON.stringify(meta));

  // Зачищаем хвост старых чанков после успешной перезаписи метаданных
  const staleKeys = new Set<string>();
  if (prevMeta && prevMeta.chunks > chunks.length) {
    for (let i = chunks.length; i < prevMeta.chunks; i += 1) {
      staleKeys.add(`${CLOUD_BACKUP_CHUNK_PREFIX}${i}`);
    }
  }
  if (existingKeys) {
    for (const key of existingKeys) {
      if (!key.startsWith(CLOUD_BACKUP_CHUNK_PREFIX) || key === CLOUD_BACKUP_META_KEY) {
        continue;
      }
      const idx = Number(key.slice(CLOUD_BACKUP_CHUNK_PREFIX.length));
      if (Number.isInteger(idx) && idx >= chunks.length) {
        staleKeys.add(key);
      }
    }
  }
  if (staleKeys.size > 0) {
    await cloudRemoveKeys(storage, [...staleKeys]).catch(() => undefined);
  }

  return meta;
}

/**
 * Восстанавливает прогресс из Telegram.WebApp.CloudStorage, проверяя метаданные и целостность JSON.
 */
export async function restoreBackupFromTelegramCloud(options?: {
  storage?: TelegramCloudStorage;
}): Promise<{ meta: CloudBackupMeta; summary: ImportSummary }> {
  const storage = resolveCloudStorage(options?.storage);
  if (!storage) {
    throw new Error('Облако Telegram недоступно в текущем окружении.');
  }

  const rawMeta = await cloudGetItem(storage, CLOUD_BACKUP_META_KEY);
  const meta = parseCloudBackupMeta(rawMeta);
  if (!meta) {
    throw new Error('В облаке Telegram ещё нет сохранённого прогресса.');
  }
  if (meta.chunks > MAX_CLOUD_BACKUP_CHUNKS) {
    throw new Error('Некорректные метаданные облачного бэкапа Telegram.');
  }

  const chunkKeys = Array.from({ length: meta.chunks }, (_, i) => `${CLOUD_BACKUP_CHUNK_PREFIX}${i}`);
  let chunkValues: string[];

  if (typeof storage.getItems === 'function') {
    const map = await new Promise<Record<string, string>>((resolve, reject) => {
      storage.getItems!(chunkKeys, (error, values) => {
        if (error) {
          reject(new Error(error));
          return;
        }
        resolve(values ?? {});
      });
    });
    chunkValues = chunkKeys.map((k) => map[k] ?? '');
  } else {
    chunkValues = await Promise.all(chunkKeys.map((k) => cloudGetItem(storage, k)));
  }

  if (chunkValues.some((v) => v.length === 0)) {
    throw new Error('Не удалось загрузить все фрагменты резервной копии из облака Telegram.');
  }

  const fullJson = chunkValues.join('');
  const summary = await importDatabaseBackup(fullJson);
  return { meta, summary };
}
