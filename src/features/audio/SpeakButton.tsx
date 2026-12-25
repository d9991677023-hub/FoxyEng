import { Volume2 } from 'lucide-react';
import { audioService } from '../../core/audio/audioService';
import { useAppStore } from '../../store/useAppStore';

interface SpeakButtonProps {
  text: string;
  audioKey?: string;
  label?: string;
  showHotkeyHint?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Кнопка озвучки с областью нажатия ≥ 44×44 px для iOS Safari.
 * Вызывает audioService.speak синхронно в onClick (без await / setTimeout),
 * чтобы браузер сохранял контекст пользовательского жеста.
 */
export function SpeakButton({
  text,
  audioKey,
  label = 'Озвучить',
  showHotkeyHint = false,
  compact = false,
  className = '',
}: SpeakButtonProps) {
  const audioAccent = useAppStore((s) => s.settings.audioAccent);
  const audioRate = useAppStore((s) => s.settings.audioRate);

  if (!audioService.isSupported()) {
    return null;
  }

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        audioService.speak(text, { accent: audioAccent, rate: audioRate, audioKey });
      }}
      className={`pressable group inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] ${
        compact ? 'px-1' : 'px-1.5'
      } ${className}`}
    >
      <span
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] text-xs font-medium transition-colors duration-150 group-hover:border-[var(--accent-border)] group-hover:text-[var(--accent-soft-text)] ${
          compact ? 'h-8 px-2' : 'h-8 px-2.5'
        }`}
      >
        <Volume2 className="h-4 w-4" strokeWidth={1.9} />
        {showHotkeyHint && (
          <kbd className="hidden rounded bg-[var(--surface-subtle)] px-1 py-0.5 font-sans text-[10px] font-semibold text-[var(--text-muted)] sm:inline-flex">
            R
          </kbd>
        )}
      </span>
    </button>
  );
}
