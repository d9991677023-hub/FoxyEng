import { fsrs, generatorParameters, Rating, State } from 'ts-fsrs';
import type { DrillTemplate, GrammarNode } from '../../content/schemas';
import { formatLocalDate, type DailyStatEntry, type ReviewLogEntry } from '../db/database';
import { makeCardId, storedToCard, type StoredCard } from '../fsrs/scheduler';

export type RetentionWindowDays = 7 | 30 | 90;

export interface DailyRetentionPoint {
  date: string;
  total: number;
  passed: number;
  retentionPct: number | null;
}

export interface RetentionStats {
  windowDays: RetentionWindowDays;
  totalReviews: number;
  passedReviews: number;
  retentionPct: number | null;
  dailySeries: DailyRetentionPoint[];
}

export interface MaturityDistribution {
  new: number;
  learning: number;
  young: number;
  mature: number;
  total: number;
}

export interface WorkloadDay {
  date: string;
  label: string;
  count: number;
}

export interface WorkloadForecast {
  days: WorkloadDay[];
  averageRetrievabilityPct: number | null;
}

export type WeakSpotStatus = 'critical' | 'needs_work' | 'solid';

export interface WeakSpotItem {
  grammarNodeId: string;
  title: string;
  cefr: string;
  totalAttempts: number;
  accuracyPct: number | null;
  lapses: number;
  stability: number;
  status: WeakSpotStatus;
  drillIds: string[];
}

export interface HeatmapDay {
  date: string;
  completedDrills: number;
  level: 0 | 1 | 2 | 3 | 4;
}

const analyticsFsrs = fsrs(
  generatorParameters({
    enable_fuzz: false,
    enable_short_term: true,
    maximum_interval: 365,
    request_retention: 0.9,
  })
);

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function addDays(date: Date, delta: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + delta);
  return copy;
}

/**
 * True Retention: процент успешных повторных ревью (rating !== Again),
 * исключая самое первое знакомство с каждой карточкой (New → Learning).
 */
export function computeRetentionStats(
  reviewLogs: ReviewLogEntry[],
  windowDays: RetentionWindowDays = 30,
  now: Date = new Date()
): RetentionStats {
  const sorted = [...reviewLogs]
    .filter((log) => !log.drillId.startsWith('dialogue:'))
    .sort((a, b) => {
      const diff = Date.parse(a.reviewedAt) - Date.parse(b.reviewedAt);
      if (diff !== 0) return diff;
      return (a.id ?? 0) - (b.id ?? 0);
    });

  // Отсекаем первое знакомство по каждой карточке
  const seenCards = new Set<string>();
  const repeatLogs: ReviewLogEntry[] = [];
  for (const log of sorted) {
    if (!seenCards.has(log.cardId)) {
      seenCards.add(log.cardId);
      continue;
    }
    repeatLogs.push(log);
  }

  const todayStart = startOfDay(now);
  const windowStart = addDays(todayStart, -(windowDays - 1));
  const dailyBuckets = new Map<string, { total: number; passed: number }>();

  for (let i = 0; i < windowDays; i++) {
    const key = formatLocalDate(addDays(windowStart, i));
    dailyBuckets.set(key, { total: 0, passed: 0 });
  }

  let totalReviews = 0;
  let passedReviews = 0;

  for (const log of repeatLogs) {
    const logDate = new Date(log.reviewedAt);
    const key = formatLocalDate(logDate);
    const bucket = dailyBuckets.get(key);
    if (!bucket) continue;

    const passed = log.rating !== Rating.Again && log.isCorrect;
    bucket.total += 1;
    totalReviews += 1;
    if (passed) {
      bucket.passed += 1;
      passedReviews += 1;
    }
  }

  const dailySeries: DailyRetentionPoint[] = Array.from(dailyBuckets.entries()).map(
    ([date, val]) => ({
      date,
      total: val.total,
      passed: val.passed,
      retentionPct: val.total > 0 ? Math.round((val.passed / val.total) * 100) : null,
    })
  );

  return {
    windowDays,
    totalReviews,
    passedReviews,
    retentionPct: totalReviews > 0 ? Math.round((passedReviews / totalReviews) * 100) : null,
    dailySeries,
  };
}

/**
 * Распределение зрелости карточек: New / Learning / Young (<21 дн) / Mature (>=21 дн).
 */
export function computeMaturityDistribution(cards: StoredCard[]): MaturityDistribution {
  let newCount = 0;
  let learning = 0;
  let young = 0;
  let mature = 0;

  for (const card of cards) {
    if (card.state === State.New) {
      newCount += 1;
    } else if (card.state === State.Learning || card.state === State.Relearning) {
      learning += 1;
    } else if (card.scheduled_days < 21) {
      young += 1;
    } else {
      mature += 1;
    }
  }

  return {
    new: newCount,
    learning,
    young,
    mature,
    total: cards.length,
  };
}

/**
 * Прогноз нагрузки на ближайшие N дней (по умолчанию 14) + средняя вероятность припоминания через ts-fsrs.
 */
export function computeWorkloadForecast(
  cards: StoredCard[],
  days = 14,
  now: Date = new Date()
): WorkloadForecast {
  const todayStart = startOfDay(now);
  const buckets = new Map<string, number>();
  const dayList: WorkloadDay[] = [];

  for (let i = 0; i < days; i++) {
    const dayDate = addDays(todayStart, i);
    const key = formatLocalDate(dayDate);
    buckets.set(key, 0);
    const label =
      i === 0
        ? 'Сег'
        : `${String(dayDate.getDate()).padStart(2, '0')}.${String(dayDate.getMonth() + 1).padStart(2, '0')}`;
    dayList.push({ date: key, label, count: 0 });
  }

  const todayKey = formatLocalDate(todayStart);
  let retrievabilitySum = 0;
  let retrievabilityCount = 0;

  for (const card of cards) {
    if (card.state === State.New) {
      continue;
    }
    const dueDate = new Date(card.due);
    const dueDayStart = startOfDay(dueDate);
    const key = formatLocalDate(dueDayStart);

    // Просроченные карточки учитываем в нагрузке на «Сегодня»
    if (dueDayStart.getTime() <= todayStart.getTime()) {
      buckets.set(todayKey, (buckets.get(todayKey) ?? 0) + 1);
    } else if (buckets.has(key)) {
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }

    try {
      const r = analyticsFsrs.get_retrievability(storedToCard(card), now, false);
      if (Number.isFinite(r)) {
        retrievabilitySum += r;
        retrievabilityCount += 1;
      }
    } catch {
      // skip invalid card snapshots safely
    }
  }

  return {
    days: dayList.map((d) => ({ ...d, count: buckets.get(d.date) ?? 0 })),
    averageRetrievabilityPct:
      retrievabilityCount > 0 ? Math.round((retrievabilitySum / retrievabilityCount) * 100) : null,
  };
}

/**
 * Карта слабых мест по каждому GrammarNode, отсортированная от критических тем к сильным.
 */
export function computeWeakSpots(
  grammarNodes: GrammarNode[],
  drills: DrillTemplate[],
  cards: StoredCard[],
  reviewLogs: ReviewLogEntry[]
): WeakSpotItem[] {
  const cardById = new Map(cards.map((c) => [c.id, c]));
  const drillsByGrammar = new Map<string, string[]>();
  const drillToGrammar = new Map<string, string>();

  for (const drill of drills) {
    drillToGrammar.set(drill.id, drill.grammarNodeId);
    const list = drillsByGrammar.get(drill.grammarNodeId) ?? [];
    list.push(drill.id);
    drillsByGrammar.set(drill.grammarNodeId, list);
  }

  // Дедупликация попыток по drillId + reviewedAt
  const attemptByKey = new Map<string, { grammarNodeId: string; isCorrect: boolean }>();
  for (const log of reviewLogs) {
    if (log.drillId.startsWith('dialogue:') || log.drillId.startsWith('verb-trainer:')) {
      continue;
    }
    const grammarId =
      log.entityType === 'grammar' ? log.entityId : drillToGrammar.get(log.drillId);
    if (!grammarId) continue;

    const key = `${grammarId}::${log.drillId}::${log.reviewedAt}`;
    if (!attemptByKey.has(key)) {
      attemptByKey.set(key, {
        grammarNodeId: grammarId,
        isCorrect: log.isCorrect && log.rating !== Rating.Again,
      });
    }
  }

  const statsByGrammar = new Map<string, { total: number; correct: number }>();
  for (const attempt of attemptByKey.values()) {
    const entry = statsByGrammar.get(attempt.grammarNodeId) ?? { total: 0, correct: 0 };
    entry.total += 1;
    if (attempt.isCorrect) entry.correct += 1;
    statsByGrammar.set(attempt.grammarNodeId, entry);
  }

  const STATUS_RANK: Record<WeakSpotStatus, number> = {
    critical: 0,
    needs_work: 1,
    solid: 2,
  };

  const items: WeakSpotItem[] = grammarNodes.map((node) => {
    const card = cardById.get(makeCardId('grammar', node.id));
    const stats = statsByGrammar.get(node.id) ?? { total: 0, correct: 0 };
    const accuracyPct = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : null;
    const lapses = card?.lapses ?? 0;
    const stability = card ? Number(card.stability.toFixed(1)) : 0;

    let status: WeakSpotStatus = 'needs_work';
    if (
      (accuracyPct !== null && accuracyPct < 65) ||
      lapses >= 2
    ) {
      status = 'critical';
    } else if (
      accuracyPct !== null &&
      accuracyPct >= 85 &&
      lapses === 0
    ) {
      status = 'solid';
    } else if (stats.total === 0) {
      status = 'needs_work';
    }

    return {
      grammarNodeId: node.id,
      title: node.title,
      cefr: node.cefr,
      totalAttempts: stats.total,
      accuracyPct,
      lapses,
      stability,
      status,
      drillIds: drillsByGrammar.get(node.id) ?? [],
    };
  });

  items.sort((a, b) => {
    const rankDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (rankDiff !== 0) return rankDiff;
    const accA = a.accuracyPct ?? 70;
    const accB = b.accuracyPct ?? 70;
    if (accA !== accB) return accA - accB;
    return b.lapses - a.lapses;
  });

  return items;
}

/**
 * Календарь активности за последние N дней (по умолчанию 60) с уровнями интенсивности 0..4.
 */
export function computeActivityHeatmap(
  dailyStats: DailyStatEntry[],
  days = 60,
  now: Date = new Date()
): HeatmapDay[] {
  const byDate = new Map(dailyStats.map((s) => [s.date, s.completedDrills]));
  const todayStart = startOfDay(now);
  const result: HeatmapDay[] = [];

  for (let i = days - 1; i >= 0; i--) {
    const date = formatLocalDate(addDays(todayStart, -i));
    const count = byDate.get(date) ?? 0;
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (count >= 15) level = 4;
    else if (count >= 10) level = 3;
    else if (count >= 5) level = 2;
    else if (count >= 1) level = 1;

    result.push({ date, completedDrills: count, level });
  }

  return result;
}
