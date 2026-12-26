export interface TelegramSafeAreaInset {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

export interface TelegramWebAppUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface TelegramBackButton {
  isVisible?: boolean;
  show: () => void;
  hide: () => void;
  onClick: (callback: () => void) => void;
  offClick: (callback: () => void) => void;
}

export type TelegramImpactStyle = 'light' | 'medium' | 'heavy' | 'rigid' | 'soft';
export type TelegramNotificationType = 'error' | 'success' | 'warning';

export interface TelegramHapticFeedback {
  impactOccurred: (style: TelegramImpactStyle) => void;
  notificationOccurred: (type: TelegramNotificationType) => void;
  selectionChanged?: () => void;
}

export interface TelegramCloudStorage {
  setItem: (
    key: string,
    value: string,
    callback?: (error: string | null, success?: boolean) => void
  ) => void;
  getItem: (
    key: string,
    callback: (error: string | null, value?: string) => void
  ) => void;
  getItems?: (
    keys: string[],
    callback: (error: string | null, values?: Record<string, string>) => void
  ) => void;
  removeItem: (
    key: string,
    callback?: (error: string | null, success?: boolean) => void
  ) => void;
  removeItems?: (
    keys: string[],
    callback?: (error: string | null, success?: boolean) => void
  ) => void;
  getKeys?: (callback: (error: string | null, keys?: string[]) => void) => void;
}

export interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: TelegramWebAppUser;
  };
  version?: string;
  platform?: string;
  colorScheme?: 'light' | 'dark';
  isExpanded?: boolean;
  safeAreaInset?: TelegramSafeAreaInset;
  contentSafeAreaInset?: TelegramSafeAreaInset;
  BackButton?: TelegramBackButton;
  HapticFeedback?: TelegramHapticFeedback;
  CloudStorage?: TelegramCloudStorage;
  ready?: () => void;
  expand?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  onEvent?: (eventType: string, callback: () => void) => void;
  offEvent?: (eventType: string, callback: () => void) => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

const LIGHT_BG_COLOR = '#f7f6f3';
const DARK_BG_COLOR = '#131110';

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.Telegram?.WebApp ?? null;
}

/**
 * Возвращает true только если приложение действительно запущено внутри Telegram Mini App
 * (присутствует непустая подписанная строка initData).
 */
export function isTelegramMiniApp(): boolean {
  const tg = getTelegramWebApp();
  return Boolean(tg && typeof tg.initData === 'string' && tg.initData.trim().length > 0);
}

export function getTelegramInitData(): string {
  const tg = getTelegramWebApp();
  return typeof tg?.initData === 'string' ? tg.initData.trim() : '';
}

export function applyTelegramSafeAreaInsets(tg: TelegramWebApp | null = getTelegramWebApp()): void {
  if (typeof document === 'undefined' || !tg || !isTelegramMiniApp()) {
    return;
  }
  const rootStyle = document.documentElement.style;
  const safeTop = typeof tg.safeAreaInset?.top === 'number' && Number.isFinite(tg.safeAreaInset.top)
    ? Math.max(0, tg.safeAreaInset.top)
    : 0;
  const contentTop =
    typeof tg.contentSafeAreaInset?.top === 'number' && Number.isFinite(tg.contentSafeAreaInset.top)
      ? Math.max(0, tg.contentSafeAreaInset.top)
      : 0;
  const totalTop = safeTop + contentTop;

  const safeBottom =
    typeof tg.safeAreaInset?.bottom === 'number' && Number.isFinite(tg.safeAreaInset.bottom)
      ? Math.max(0, tg.safeAreaInset.bottom)
      : 0;
  const contentBottom =
    typeof tg.contentSafeAreaInset?.bottom === 'number' &&
    Number.isFinite(tg.contentSafeAreaInset.bottom)
      ? Math.max(0, tg.contentSafeAreaInset.bottom)
      : 0;
  const totalBottom = safeBottom + contentBottom;

  if (totalTop > 0) {
    rootStyle.setProperty('--app-safe-top', `max(env(safe-area-inset-top, 0px), ${totalTop}px)`);
  } else {
    rootStyle.setProperty('--app-safe-top', 'env(safe-area-inset-top, 0px)');
  }

  if (totalBottom > 0) {
    rootStyle.setProperty(
      '--app-safe-bottom',
      `max(env(safe-area-inset-bottom, 0px), ${totalBottom}px)`
    );
  } else {
    rootStyle.setProperty('--app-safe-bottom', 'env(safe-area-inset-bottom, 0px)');
  }
}

let initializedOnce = false;

/**
 * Инициализирует Telegram Mini App и синхронизирует тему и safe-area отступы.
 * Безопасно вызывать повторно при переключении светлой/тёмной темы.
 */
export function initTelegramApp(isDark: boolean): void {
  if (!isTelegramMiniApp()) {
    return;
  }
  const tg = getTelegramWebApp();
  if (!tg) {
    return;
  }

  if (!initializedOnce) {
    initializedOnce = true;
    try {
      tg.ready?.();
    } catch {
      // Ignore Telegram SDK errors
    }
    try {
      tg.expand?.();
    } catch {
      // Ignore Telegram SDK errors
    }
  }

  const targetColor = isDark ? DARK_BG_COLOR : LIGHT_BG_COLOR;
  try {
    tg.setHeaderColor?.(targetColor);
  } catch {
    // Ignore unsupported setHeaderColor in older clients
  }
  try {
    tg.setBackgroundColor?.(targetColor);
  } catch {
    // Ignore unsupported setBackgroundColor in older clients
  }

  applyTelegramSafeAreaInsets(tg);
}

/**
 * Подписывается на изменения safeAreaInset / contentSafeAreaInset внутри Telegram Mini App.
 */
export function bindTelegramSafeAreaEvents(): () => void {
  if (!isTelegramMiniApp()) {
    return () => {};
  }
  const tg = getTelegramWebApp();
  if (!tg || typeof tg.onEvent !== 'function') {
    return () => {};
  }

  const handler = () => applyTelegramSafeAreaInsets(tg);
  try {
    tg.onEvent('safeAreaChanged', handler);
    tg.onEvent('contentSafeAreaChanged', handler);
  } catch {
    return () => {};
  }

  return () => {
    try {
      tg.offEvent?.('safeAreaChanged', handler);
      tg.offEvent?.('contentSafeAreaChanged', handler);
    } catch {
      // Ignore cleanup errors
    }
  };
}

/**
 * Управляет системной кнопкой «Назад» Telegram на внутренних экранах
 * и возвращает функцию очистки для useEffect.
 */
export function bindTelegramBackButton(visible: boolean, onBack: () => void): () => void {
  if (!isTelegramMiniApp()) {
    return () => {};
  }
  const backButton = getTelegramWebApp()?.BackButton;
  if (!backButton) {
    return () => {};
  }

  if (!visible) {
    try {
      backButton.hide();
    } catch {
      // Ignore hide errors
    }
    return () => {};
  }

  try {
    backButton.onClick(onBack);
    backButton.show();
  } catch {
    // Ignore show/onClick errors
  }

  return () => {
    try {
      backButton.offClick(onBack);
      backButton.hide();
    } catch {
      // Ignore cleanup errors
    }
  };
}
