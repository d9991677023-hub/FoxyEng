/**
 * Запрос постоянного хранилища (Storage API) для защиты IndexedDB от вытеснения
 * браузером (в т.ч. 7-дневной очистки ITP в iOS Safari для неустановленных сайтов).
 *
 * Модуль чистый и не зависит от React: navigator передаётся явно для тестов.
 */

export type StoragePersistenceStatus = 'unknown' | 'unsupported' | 'persisted' | 'denied';

export interface StorageManagerLike {
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
}

export interface NavigatorLike {
  storage?: StorageManagerLike;
}

function getDefaultNavigator(): NavigatorLike | undefined {
  return typeof navigator === 'undefined' ? undefined : (navigator as NavigatorLike);
}

/**
 * Проверяет текущий статус и при необходимости запрашивает persist().
 * Никогда не бросает исключений: в худшем случае возвращает 'unsupported' / 'denied'.
 */
export async function requestPersistentStorage(
  nav: NavigatorLike | undefined = getDefaultNavigator()
): Promise<StoragePersistenceStatus> {
  const storage = nav?.storage;
  if (!storage || typeof storage.persist !== 'function') {
    return 'unsupported';
  }
  try {
    if (typeof storage.persisted === 'function' && (await storage.persisted())) {
      return 'persisted';
    }
    return (await storage.persist()) ? 'persisted' : 'denied';
  } catch {
    return 'denied';
  }
}
