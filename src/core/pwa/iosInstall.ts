export interface IosInstallCheckInput {
  userAgent: string;
  maxTouchPoints?: number;
  isStandalone: boolean;
  dismissed: boolean;
}

/**
 * Определяет, нужно ли показывать подсказку установки PWA на экран «Домой» в iOS Safari.
 */
export function isIosSafariInstallEligible(input: IosInstallCheckInput): boolean {
  if (input.dismissed || input.isStandalone) {
    return false;
  }

  const ua = input.userAgent;
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && (input.maxTouchPoints ?? 0) > 1);
  if (!isIosDevice) {
    return false;
  }

  // Исключаем сторонние браузеры на iOS, где нет стандартного Share → «На экран Домой»
  const isNonSafariIos = /CriOS|FxiOS|EdgiOS|OPiOS|YaBrowser|DuckDuckGo/i.test(ua);
  if (isNonSafariIos) {
    return false;
  }

  return /Safari/i.test(ua);
}

export function detectBrowserIosInstallEligible(dismissed: boolean): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const nav = navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    Boolean(nav.standalone) ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches);

  return isIosSafariInstallEligible({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    isStandalone,
    dismissed,
  });
}
