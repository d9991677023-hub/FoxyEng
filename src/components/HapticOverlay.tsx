import { hapticsService } from '@/core/feedback/hapticsService';
import { useAppStore } from '@/store/useAppStore';

interface HapticOverlayProps {
  disabled?: boolean;
}

/**
 * Прозрачный оверлей для нативного Taptic Engine на iOS 18–26.5+ / iOS 27.
 * Начиная с iOS 26.5 WebKit игнорирует программный label.click() для <input type="checkbox" switch>,
 * поэтому физическое нажатие пальцем должно попадать непосредственно на <label>,
 * связанный с нативным switch-элементом.
 *
 * Родительская кнопка обязана иметь `position: relative` (у coss/ui `Button` уже есть).
 */
export function HapticOverlay({ disabled = false }: HapticOverlayProps) {
  const hapticsEnabled = useAppStore((s) => s.settings.hapticsEnabled);

  if (
    disabled ||
    !hapticsEnabled ||
    hapticsService.isTelegramHapticsSupported() ||
    !hapticsService.isIosTapticSupported()
  ) {
    return null;
  }

  return (
    <label
      aria-hidden="true"
      className="absolute inset-0 z-10 cursor-pointer rounded-[inherit] touch-manipulation [-webkit-tap-highlight-color:transparent]"
    >
      <input
        type="checkbox"
        {...({ switch: '' } as Record<string, string>)}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute m-0 size-px opacity-0"
        onClick={(e) => e.stopPropagation()}
      />
    </label>
  );
}
