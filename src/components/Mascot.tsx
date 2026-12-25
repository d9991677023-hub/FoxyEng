import celebrateUrl from '../assets/mascot/celebrate.webp';
import happyUrl from '../assets/mascot/happy.webp';
import idleUrl from '../assets/mascot/idle.webp';
import oopsUrl from '../assets/mascot/oops.webp';
import thinkingUrl from '../assets/mascot/thinking.webp';

export type MascotMood = 'idle' | 'happy' | 'oops' | 'thinking' | 'celebrate';
export type MascotSize = 'sm' | 'md' | 'lg';

interface MascotProps {
  mood: MascotMood;
  size?: MascotSize;
  className?: string;
  alt?: string;
}

const MOOD_SRC: Readonly<Record<MascotMood, string>> = {
  idle: idleUrl,
  happy: happyUrl,
  oops: oopsUrl,
  thinking: thinkingUrl,
  celebrate: celebrateUrl,
};

const MOOD_DEFAULT_ALT: Readonly<Record<MascotMood, string>> = {
  idle: 'Лисичка Foxy',
  happy: 'Лисичка Foxy радуется правильному ответу',
  oops: 'Лисичка Foxy подбадривает после ошибки',
  thinking: 'Лисичка Foxy размышляет',
  celebrate: 'Лисичка Foxy празднует успех',
};

const SIZE_CLASSES: Readonly<Record<MascotSize, string>> = {
  sm: 'h-[52px] w-auto max-w-[56px]',
  md: 'h-24 w-auto max-w-28',
  lg: 'h-32 w-auto max-w-36',
};

/**
 * 3D-маскот FoxyEng. Все WebP-изображения импортируются статически,
 * поэтому корректно работают с любым VITE_BASE_PATH и кэшируются в Service Worker.
 */
export function Mascot({ mood, size = 'md', className = '', alt }: MascotProps) {
  return (
    <img
      key={mood}
      src={MOOD_SRC[mood]}
      alt={alt ?? MOOD_DEFAULT_ALT[mood]}
      decoding="async"
      draggable={false}
      className={`animate-mascot-in mascot-shadow pointer-events-none shrink-0 select-none object-contain ${SIZE_CLASSES[size]} ${className}`}
    />
  );
}
