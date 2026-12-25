import { Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { audioService } from '@/core/audio/audioService';
import { useAppStore } from '@/store/useAppStore';

interface SpeakButtonProps {
  text: string;
  audioKey?: string;
  label?: string;
  showHotkeyHint?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Кнопка озвучки на coss/ui Button с областью нажатия ≥ 44×44 px для iOS Safari.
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
    <Button
      type="button"
      variant="ghost"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        audioService.speak(text, { accent: audioAccent, rate: audioRate, audioKey });
      }}
      className={cn(
        'pressable group h-auto min-h-11 min-w-11 shrink-0 rounded-xl p-1 text-muted-foreground hover:bg-transparent',
        className
      )}
    >
      <span
        className={cn(
          'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-border bg-card text-xs font-medium text-muted-foreground transition-colors duration-150 group-hover:border-[var(--primary-border)] group-hover:text-[var(--primary-soft-foreground)]',
          compact ? 'px-2' : 'px-2.5'
        )}
      >
        <Volume2 className="h-4 w-4" strokeWidth={1.9} />
        {showHotkeyHint && (
          <kbd className="hidden rounded bg-muted px-1 py-0.5 font-sans text-[10px] font-semibold text-muted-foreground sm:inline-flex">
            R
          </kbd>
        )}
      </span>
    </Button>
  );
}
