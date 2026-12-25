import { useEffect } from 'react';

interface UseSessionHotkeysParams {
  enabled: boolean;
  hasResult: boolean;
  isMicroRule: boolean;
  onSelectOptionNumber: (oneBasedIndex: number) => void;
  onSelectRatingNumber?: (oneBasedIndex: number) => void;
  onCheckOrAdvance: () => void;
  onReplayAudio: () => void;
  onRevealHint: () => void;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return true;
  }
  return target.isContentEditable;
}

/**
 * Клавиатурная навигация внутри сессии (без горизонтальных свайпов).
 * Защищает текстовые поля от перехвата 1-4, R, H и предотвращает двойной Enter.
 * После проверки ответа клавиши 1–4 выбирают оценку FSRS (Снова/Трудно/Хорошо/Легко).
 */
export function useSessionHotkeys({
  enabled,
  hasResult,
  isMicroRule,
  onSelectOptionNumber,
  onSelectRatingNumber,
  onCheckOrAdvance,
  onReplayAudio,
  onRevealHint,
}: UseSessionHotkeysParams): void {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const typing = isTypingTarget(event.target);

      if (event.key === 'Enter') {
        if (event.repeat) {
          return;
        }
        // Когда ответ уже проверен или открыто микро-правило, Enter переходит дальше
        if (hasResult || isMicroRule) {
          event.preventDefault();
          onCheckOrAdvance();
          return;
        }
        // Внутри <form> (morph_drill / micro_translate) сам элемент управляет отправкой;
        // вне текстовых полей запускаем проверку вручную.
        if (!typing) {
          event.preventDefault();
          onCheckOrAdvance();
        }
        return;
      }

      // Все остальные шорткаты строго игнорируются при фокусе в input/textarea.
      if (typing) {
        return;
      }

      if (!isMicroRule && ['1', '2', '3', '4'].includes(event.key)) {
        const index = Number(event.key);
        event.preventDefault();
        if (hasResult) {
          onSelectRatingNumber?.(index);
        } else {
          onSelectOptionNumber(index);
        }
        return;
      }

      const lower = event.key.toLowerCase();
      if (lower === 'r' && !isMicroRule) {
        event.preventDefault();
        onReplayAudio();
        return;
      }

      if (lower === 'h' && !hasResult && !isMicroRule) {
        event.preventDefault();
        onRevealHint();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    enabled,
    hasResult,
    isMicroRule,
    onSelectOptionNumber,
    onSelectRatingNumber,
    onCheckOrAdvance,
    onReplayAudio,
    onRevealHint,
  ]);
}
