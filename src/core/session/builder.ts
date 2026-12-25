import type { DrillTemplate, DrillType, GrammarNode } from '../../content/schemas';
import { selectDueCards, type StoredCard } from '../fsrs/scheduler';

export type SessionStage = 'warmup' | 'micro_rule' | 'drill' | 'retry';

export type SessionItem =
  | {
      uid: string;
      stage: 'micro_rule';
      grammarNode: GrammarNode;
    }
  | {
      uid: string;
      stage: 'warmup' | 'drill' | 'retry';
      drill: DrillTemplate;
      isRetry: boolean;
    };

export interface BuildSessionInput {
  grammarNodes: GrammarNode[];
  drills: DrillTemplate[];
  cards: StoredCard[];
  now?: Date;
  maxWarmup?: number;
  maxDrills?: number;
}

export interface BuiltSession {
  items: SessionItem[];
  warmupCount: number;
  microRuleCount: number;
  drillCount: number;
  dueCardsCount: number;
}

const DRILL_TYPE_ORDER: DrillType[] = [
  'contrast_cloze',
  'morph_drill',
  'tile_builder',
  'error_spotting',
  'micro_translate',
];

/**
 * Сортирует упражнения так, чтобы в начале сессии были представлены все 5 типов дриллов.
 */
function orderDrillsByTypeVariety(drills: DrillTemplate[]): DrillTemplate[] {
  const buckets = new Map<DrillType, DrillTemplate[]>();
  for (const type of DRILL_TYPE_ORDER) {
    buckets.set(type, []);
  }
  for (const drill of drills) {
    buckets.get(drill.type)?.push(drill);
  }

  const ordered: DrillTemplate[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const type of DRILL_TYPE_ORDER) {
      const bucket = buckets.get(type);
      const next = bucket?.shift();
      if (next) {
        ordered.push(next);
        added = true;
      }
    }
  }
  return ordered;
}

/**
 * Собирает ежедневную сессию в 4 фазы:
 * 1) FSRS-разминка (due-карточки → быстрые дриллы)
 * 2) Микро-правило (карточка грамматического контраста)
 * 3) Основной активный дрилл (все 5 типов упражнений)
 * 4) Повтор ошибок в хвосте (добавляется динамически через enqueueRetryItem)
 */
export function buildDailySession(input: BuildSessionInput): BuiltSession {
  const now = input.now ?? new Date();
  const maxWarmup = input.maxWarmup ?? 2;
  const maxDrills = input.maxDrills ?? 8;

  const dueCards = selectDueCards(input.cards, now);
  const usedDrillIds = new Set<string>();
  const items: SessionItem[] = [];

  // 1) FSRS-разминка: берём ранее изученные (или первые due) карточки и находим для них дриллы
  const warmupDrills: DrillTemplate[] = [];
  for (const card of dueCards) {
    if (warmupDrills.length >= maxWarmup) break;
    const match = input.drills.find((d) => {
      if (usedDrillIds.has(d.id)) return false;
      if (card.entityType === 'grammar') {
        return d.grammarNodeId === card.entityId;
      }
      return d.lexemeIds.includes(card.entityId);
    });
    if (match) {
      usedDrillIds.add(match.id);
      warmupDrills.push(match);
    }
  }

  warmupDrills.forEach((drill, idx) => {
    items.push({
      uid: `warmup-${drill.id}-${idx}`,
      stage: 'warmup',
      drill,
      isRetry: false,
    });
  });

  // 2) Микро-правило: выбираем тему, которая встречается в due-карточках или первую тему
  const dueGrammarIds = new Set(
    dueCards.filter((c) => c.entityType === 'grammar').map((c) => c.entityId)
  );
  const focusGrammar =
    input.grammarNodes.find((g) => dueGrammarIds.has(g.id)) ?? input.grammarNodes[0];

  let microRuleCount = 0;
  if (focusGrammar) {
    items.push({
      uid: `rule-${focusGrammar.id}`,
      stage: 'micro_rule',
      grammarNode: focusGrammar,
    });
    microRuleCount = 1;
  }

  // 3) Основной дрилл: приоритет на разнообразие всех 5 типов упражнений
  const remainingDrills = orderDrillsByTypeVariety(
    input.drills.filter((d) => !usedDrillIds.has(d.id))
  ).slice(0, maxDrills);

  remainingDrills.forEach((drill, idx) => {
    items.push({
      uid: `drill-${drill.id}-${idx}`,
      stage: 'drill',
      drill,
      isRetry: false,
    });
  });

  return {
    items,
    warmupCount: warmupDrills.length,
    microRuleCount,
    drillCount: remainingDrills.length,
    dueCardsCount: dueCards.length,
  };
}

/**
 * Помещает ошибочно решённое задание в хвост очереди на повторное прохождение.
 */
export function enqueueRetryItem(
  queue: SessionItem[],
  drill: DrillTemplate,
  retryCounter: number
): SessionItem[] {
  return [
    ...queue,
    {
      uid: `retry-${drill.id}-${retryCounter}`,
      stage: 'retry',
      drill,
      isRetry: true,
    },
  ];
}
