import { getTelegramWebApp, isTelegramMiniApp } from '../telegram/telegramService';

export type HapticPattern = 'tap' | 'success' | 'error' | 'warning' | 'celebrate';

export interface FeedbackPreferences {
  hapticsEnabled: boolean;
  uiSoundsEnabled: boolean;
}

const VIBRATION_PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 10,
  success: [15, 40, 22],
  error: [30, 35, 30],
  warning: [20, 40, 20],
  celebrate: [18, 35, 18, 35, 32],
};

interface ToneStep {
  freq: number;
  durationSec: number;
  delaySec: number;
  type: OscillatorType;
  gain: number;
}

const UI_SOUND_PATTERNS: Record<HapticPattern, ToneStep[]> = {
  tap: [{ freq: 520, durationSec: 0.035, delaySec: 0, type: 'sine', gain: 0.05 }],
  success: [
    { freq: 587.33, durationSec: 0.08, delaySec: 0, type: 'triangle', gain: 0.07 },
    { freq: 880, durationSec: 0.14, delaySec: 0.07, type: 'triangle', gain: 0.07 },
  ],
  error: [
    { freq: 240, durationSec: 0.09, delaySec: 0, type: 'sawtooth', gain: 0.045 },
    { freq: 185, durationSec: 0.13, delaySec: 0.08, type: 'sawtooth', gain: 0.04 },
  ],
  warning: [
    { freq: 440, durationSec: 0.07, delaySec: 0, type: 'triangle', gain: 0.055 },
    { freq: 392, durationSec: 0.09, delaySec: 0.06, type: 'triangle', gain: 0.05 },
  ],
  celebrate: [
    { freq: 523.25, durationSec: 0.08, delaySec: 0, type: 'triangle', gain: 0.065 },
    { freq: 659.25, durationSec: 0.08, delaySec: 0.075, type: 'triangle', gain: 0.065 },
    { freq: 783.99, durationSec: 0.09, delaySec: 0.15, type: 'triangle', gain: 0.07 },
    { freq: 1046.5, durationSec: 0.18, delaySec: 0.23, type: 'triangle', gain: 0.075 },
  ],
};

type AudioContextCtor = typeof AudioContext;

const IOS_SWITCH_INPUT_ID = 'foxyeng-ios-haptic-switch';

function detectIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1)
  );
}

class HapticsService {
  private prefs: FeedbackPreferences = {
    hapticsEnabled: true,
    uiSoundsEnabled: true,
  };
  private audioCtx: AudioContext | null = null;
  private iosHapticLabel: HTMLLabelElement | null = null;

  configure(partial: Partial<FeedbackPreferences>): void {
    this.prefs = { ...this.prefs, ...partial };
  }

  getPreferences(): FeedbackPreferences {
    return { ...this.prefs };
  }

  isTelegramHapticsSupported(): boolean {
    if (!isTelegramMiniApp()) return false;
    const hf = getTelegramWebApp()?.HapticFeedback;
    return Boolean(
      hf &&
        typeof hf.impactOccurred === 'function' &&
        typeof hf.notificationOccurred === 'function'
    );
  }

  isVibrationSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  }

  isIosTapticSupported(): boolean {
    return typeof document !== 'undefined' && detectIosDevice();
  }

  isHapticsSupported(): boolean {
    return (
      this.isTelegramHapticsSupported() ||
      this.isVibrationSupported() ||
      this.isIosTapticSupported()
    );
  }

  /**
   * Запускает тактильный отклик по приоритету:
   * 1. Telegram WebApp HapticFeedback (внутри Telegram Mini App)
   * 2. navigator.vibrate (Android)
   * 3. iOS 17.4+ Taptic Engine switch-трюк (iOS Safari PWA)
   * Вызывать строго синхронно в контексте пользовательского жеста (клик/тап).
   */
  trigger(pattern: HapticPattern = 'tap'): void {
    if (this.prefs.hapticsEnabled) {
      if (this.isTelegramHapticsSupported()) {
        this.triggerTelegramHaptic(pattern);
      } else if (this.isVibrationSupported()) {
        try {
          navigator.vibrate(VIBRATION_PATTERNS[pattern]);
        } catch {
          // Ignore blocked or unsupported vibration calls
        }
      } else if (this.isIosTapticSupported()) {
        this.triggerIosTapticSwitch();
      }
    }

    if (this.prefs.uiSoundsEnabled) {
      this.playToneSequence(UI_SOUND_PATTERNS[pattern]);
    }
  }

  private triggerTelegramHaptic(pattern: HapticPattern): void {
    const hf = getTelegramWebApp()?.HapticFeedback;
    if (!hf) return;
    try {
      switch (pattern) {
        case 'tap':
          hf.impactOccurred('light');
          break;
        case 'success':
        case 'celebrate':
          hf.notificationOccurred('success');
          break;
        case 'error':
          hf.notificationOccurred('error');
          break;
        case 'warning':
          hf.notificationOccurred('warning');
          break;
      }
    } catch {
      // Ignore Telegram HapticFeedback errors
    }
  }

  /**
   * Тестовый отклик из настроек (вызывается напрямую из onClick).
   */
  testFeedback(): void {
    this.trigger('success');
  }

  /**
   * Нативный Taptic Engine на iOS 17.4+ Safari / PWA:
   * синхронный клик по <label>, связанному с <input type="checkbox" switch>,
   * вызывает системный тактильный щелчок UIKit без скролла и без показа элемента.
   */
  private triggerIosTapticSwitch(): void {
    if (typeof document === 'undefined' || !document.body) return;
    try {
      const label = this.ensureIosSwitchElements();
      if (label) {
        label.click();
      }
    } catch {
      // Ignore DOM errors in restricted environments
    }
  }

  private ensureIosSwitchElements(): HTMLLabelElement | null {
    if (typeof document === 'undefined' || !document.body) return null;

    if (this.iosHapticLabel && this.iosHapticLabel.isConnected) {
      return this.iosHapticLabel;
    }

    const existingInput = document.getElementById(IOS_SWITCH_INPUT_ID);
    if (existingInput && existingInput.parentElement) {
      const existingLabel = existingInput.parentElement.querySelector(
        `label[for="${IOS_SWITCH_INPUT_ID}"]`
      );
      if (existingLabel) {
        this.iosHapticLabel = existingLabel as HTMLLabelElement;
        return this.iosHapticLabel;
      }
    }

    const container = document.createElement('div');
    container.setAttribute('aria-hidden', 'true');
    container.style.cssText =
      'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = IOS_SWITCH_INPUT_ID;
    input.tabIndex = -1;
    input.setAttribute('switch', '');
    input.setAttribute('aria-hidden', 'true');

    const label = document.createElement('label');
    label.htmlFor = IOS_SWITCH_INPUT_ID;
    label.setAttribute('aria-hidden', 'true');

    container.appendChild(input);
    container.appendChild(label);
    document.body.appendChild(container);

    this.iosHapticLabel = label;
    return label;
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.audioCtx) return this.audioCtx;
    const win = window as Window & { webkitAudioContext?: AudioContextCtor };
    const Ctor = window.AudioContext ?? win.webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.audioCtx = new Ctor();
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private playToneSequence(steps: ToneStep[]): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const baseTime = ctx.currentTime;
      for (const step of steps) {
        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();
        osc.type = step.type;
        osc.frequency.setValueAtTime(step.freq, baseTime + step.delaySec);

        gainNode.gain.setValueAtTime(0.0001, baseTime + step.delaySec);
        gainNode.gain.exponentialRampToValueAtTime(step.gain, baseTime + step.delaySec + 0.01);
        gainNode.gain.exponentialRampToValueAtTime(
          0.0001,
          baseTime + step.delaySec + step.durationSec
        );

        osc.connect(gainNode);
        gainNode.connect(ctx.destination);
        osc.start(baseTime + step.delaySec);
        osc.stop(baseTime + step.delaySec + step.durationSec + 0.02);
      }
    } catch {
      // Ignore Web Audio errors when autoplay is blocked
    }
  }
}

export const hapticsService = new HapticsService();
