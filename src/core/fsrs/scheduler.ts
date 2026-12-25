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
 * Возвращает прогноз дат следующего показа для всех 4 оценок FSRS.
 */
export function previewNextIntervals(
  stored: StoredCard,
  now: Date = new Date()
): Record<ReviewRating, Date> {
  const card = storedToCard(stored);
  return {
    again: scheduler.next(card, now, Rating.Again).card.due,
    hard: scheduler.next(card, now, Rating.Hard).card.due,
    good: scheduler.next(card, now, Rating.Good).card.due,
    easy: scheduler.next(card, now, Rating.Easy).card.due,
  };
}

export function isCardDue(stored: StoredCard, now: Date = new Date()): boolean {
  return new Date(stored.due).getTime() <= now.getTime();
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
 * Преобразует результат попытки упражнения в оценку FSRS.
 */
export function ratingFromAttempt(isCorrect: boolean, usedHint: boolean, isRetry: boolean): ReviewRating {
  if (!isCorrect) return 'again';
  if (isRetry || usedHint) return 'hard';
  return 'good';
}
