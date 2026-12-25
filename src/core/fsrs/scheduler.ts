import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type Grade,
  type RecordLogItem,
} from 'ts-fsrs';

export type CardEntityType = 'grammar' | 'lexeme';

export interface StoredCard {
  id: string;
  entityType: CardEntityType;
  entityId: string;
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  learning_steps: number;
  state: State;
  last_review: string | null;
}

export interface ReviewOutcome {
  card: StoredCard;
  nextIntervalDays: number;
  nextDue: Date;
  rating: Grade;
  log: RecordLogItem['log'];
}

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export const REVIEW_RATINGS: readonly ReviewRating[] = ['again', 'hard', 'good', 'easy'];

export const RATING_LABELS_RU: Readonly<Record<ReviewRating, string>> = {
  again: 'Снова',
  hard: 'Трудно',
  good: 'Хорошо',
  easy: 'Легко',
};

const RATING_MAP: Record<ReviewRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

const scheduler = fsrs(
  generatorParameters({
    enable_fuzz: false,
    enable_short_term: true,
    maximum_interval: 365,
    request_retention: 0.9,
  })
);

export function makeCardId(entityType: CardEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}

export function cardToStored(
  entityType: CardEntityType,
  entityId: string,
  card: Card
): StoredCard {
  return {
    id: makeCardId(entityType, entityId),
    entityType,
    entityId,
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    learning_steps: card.learning_steps,
    state: card.state,
    last_review: card.last_review ? card.last_review.toISOString() : null,
  };
}

export function storedToCard(stored: StoredCard): Card {
  return {
    due: new Date(stored.due),
    stability: stored.stability,
    difficulty: stored.difficulty,
    elapsed_days: stored.elapsed_days,
    scheduled_days: stored.scheduled_days,
    reps: stored.reps,
    lapses: stored.lapses,
    learning_steps: stored.learning_steps,
    state: stored.state,
    last_review: stored.last_review ? new Date(stored.last_review) : undefined,
  };
}

export function createNewStoredCard(
  entityType: CardEntityType,
  entityId: string,
  now: Date = new Date()
): StoredCard {
  const empty = createEmptyCard(now);
  return cardToStored(entityType, entityId, empty);
}

/**
 * Рассчитывает следующее FSRS-состояние карточки на основе оценки.
 */
export function reviewStoredCard(
  stored: StoredCard,
  rating: ReviewRating,
  now: Date = new Date()
): ReviewOutcome {
  const grade = RATING_MAP[rating];
  const currentCard = storedToCard(stored);
  const result = scheduler.next(currentCard, now, grade);
  const updated = cardToStored(stored.entityType, stored.entityId, result.card);

  return {
    card: updated,
    nextIntervalDays: result.card.scheduled_days,
    nextDue: result.card.due,
    rating: grade,
    log: result.log,
  };
}

/**
 * Возвращает прогноз дат следующего показа для всех 4 оценок FSRS через scheduler.repeat().
 */
export function previewNextIntervals(
  stored: StoredCard,
  now: Date = new Date()
): Record<ReviewRating, Date> {
  const card = storedToCard(stored);
  const preview = scheduler.repeat(card, now);
  return {
    again: preview[Rating.Again].card.due,
    hard: preview[Rating.Hard].card.due,
    good: preview[Rating.Good].card.due,
    easy: preview[Rating.Easy].card.due,
  };
}

/**
 * Форматирует интервал до следующего повторения на русском языке.
 */
export function formatIntervalRu(dueDate: Date, now: Date = new Date()): string {
  const diffMs = Math.max(0, dueDate.getTime() - now.getTime());
  const diffMinutes = diffMs / (1000 * 60);

  if (diffMinutes < 10) {
    return '< 10 мин';
  }
  if (diffMinutes < 60) {
    return `${Math.round(diffMinutes)} мин`;
  }

  const diffHours = diffMinutes / 60;
  if (diffHours < 24) {
    return `${Math.round(diffHours)} ч`;
  }

  const diffDays = diffHours / 24;
  if (diffDays < 7) {
    return `${Math.round(diffDays)} дн`;
  }
  if (diffDays < 30) {
    return `${Math.max(1, Math.round(diffDays / 7))} нед`;
  }
  if (diffDays < 365) {
    return `${Math.max(1, Math.round(diffDays / 30))} мес`;
  }

  return `${Math.max(1, Math.round(diffDays / 365))} г`;
}

export function isCardDue(stored: StoredCard, now: Date = new Date()): boolean {
  return new Date(stored.due).getTime() <= now.getTime();
}

export interface DueCardsBreakdown {
  /** Уже изучавшиеся карточки, срок повтора которых наступил. */
  review: number;
  /** Ни разу не изучавшиеся карточки (State.New). */
  fresh: number;
}

/**
 * Разделяет карточки на реальные повторы (due и не New) и ещё не изученные (New).
 */
export function countDueCards(cards: StoredCard[], now: Date = new Date()): DueCardsBreakdown {
  let review = 0;
  let fresh = 0;
  for (const card of cards) {
    if (card.state === State.New) {
      fresh += 1;
    } else if (isCardDue(card, now)) {
      review += 1;
    }
  }
  return { review, fresh };
}

/**
 * Выбирает due-карточки, сортируя сначала самые просроченные и уже изучавшиеся.
 */
export function selectDueCards(
  cards: StoredCard[],
  now: Date = new Date(),
  limit?: number
): StoredCard[] {
  const due = cards
    .filter((card) => isCardDue(card, now))
    .sort((a, b) => {
      const aNew = a.state === State.New ? 1 : 0;
      const bNew = b.state === State.New ? 1 : 0;
      if (aNew !== bNew) return aNew - bNew;
      return new Date(a.due).getTime() - new Date(b.due).getTime();
    });

  return limit !== undefined ? due.slice(0, limit) : due;
}

/**
 * Чистая функция автооценки FSRS по результату ответа (Sprint 1B):
 * - неверный ответ → again
 * - верный ответ с подсказкой → hard
 * - чистый верный ответ → good
 */
export function deriveDefaultRating(params: {
  isCorrect: boolean;
  usedHint?: boolean;
}): ReviewRating {
  if (!params.isCorrect) return 'again';
  if (params.usedHint) return 'hard';
  return 'good';
}

/**
 * Обратная совместимость для Sprint 0/1A вызовов.
 */
export function ratingFromAttempt(
  isCorrect: boolean,
  usedHint: boolean,
  isRetry: boolean
): ReviewRating {
  if (!isCorrect) return 'again';
  if (isRetry || usedHint) return 'hard';
  return 'good';
}
