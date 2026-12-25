import type { Dialogue, DrillTemplate, DrillType, GrammarNode } from '../../content/schemas';
import { selectDueCards, type StoredCard } from '../fsrs/scheduler';

export type SessionStage = 'warmup' | 'micro_rule' | 'drill' | 'retry' | 'dialogue';

export type SessionItem =
  | {
      uid: string;
      stage: 'micro_rule';
      grammarNode: GrammarNode;
    }
  | {
      uid: string;
      stage: 'dialogue';
      dialogue: Dialogue;
    }
  | {
      uid: string;
      stage: 'warmup' | 'drill' | 'retry';
      drill: DrillTemplate;
      isRetry: boolean;
    };

export type SessionLength = 'quick' | 'standard' | 'deep';

export const SESSION_LENGTH_PRESETS: Readonly<
  Record<
    SessionLength,
    { labelRu: string; shortLabelRu: string; minutes: number; maxWarmup: number; maxDrills: number; targetTotal: number }
  >
> = {
  quick: {
    labelRu: 'Быстрая (~5 мин)',
    shortLabelRu: '5 мин',
    minutes: 5,
    maxWarmup: 1,
    maxDrills: 5,
    targetTotal: 6,
  },
  standard: {
    labelRu: 'Стандарт (~10 мин)',
    shortLabelRu: '10 мин',
    minutes: 10,
    maxWarmup: 2,
    maxDrills: 8,
    targetTotal: 10,
  },
  deep: {
    labelRu: 'Глубокая (~15 мин)',
    shortLabelRu: '15 мин',
    minutes: 15,
    maxWarmup: 3,
    maxDrills: 13,
    targetTotal: 16,
  },
};

export interface BuildSessionInput {
  grammarNodes: GrammarNode[];
  drills: DrillTemplate[];
  dialogues?: Dialogue[];
  lastSeenDialogueIds?: Record<string, string>;
  drillLastSeenMap?: Record<string, string>;
  cards: StoredCard[];
  now?: Date;
  sessionLength?: SessionLength;
  maxWarmup?: number;
  maxDrills?: number;
}

export interface BuiltSession {
  items: SessionItem[];
  warmupCount: number;
  microRuleCount: number;
  drillCount: number;
  dialogueCount: number;
  dueCardsCount: number;
}

const DRILL_TYPE_ORDER: DrillType[] = [
  'contrast_cloze',
  'morph_drill',
  'tile_builder',
  'error_spotting',
  'micro_translate',
];

export function buildDrillLastSeenMap(
  reviewLogs: ReadonlyArray<{ drillId: string; reviewedAt: string }>
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const log of reviewLogs) {
    const prev = map[log.drillId];
    if (!prev || Date.parse(log.reviewedAt) > Date.parse(prev)) {
      map[log.drillId] = log.reviewedAt;
    }
  }
  return map;
}

function getLastSeenTimestamp(drillId: string, lastSeenMap?: Record<string, string>): number {
  const raw = lastSeenMap?.[drillId];
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function sortByLeastRecentlySeen(
  drills: DrillTemplate[],
  lastSeenMap?: Record<string, string>
): DrillTemplate[] {
  if (!lastSeenMap || Object.keys(lastSeenMap).length === 0) {
    return drills;
  }
  return [...drills].sort(
    (a, b) => getLastSeenTimestamp(a.id, lastSeenMap) - getLastSeenTimestamp(b.id, lastSeenMap)
  );
}

function orderDrillsByTypeVariety(
  drills: DrillTemplate[],
  lastSeenMap?: Record<string, string>
): DrillTemplate[] {
  const buckets = new Map<DrillType, DrillTemplate[]>();
  for (const type of DRILL_TYPE_ORDER) {
    buckets.set(type, []);
  }
  for (const drill of sortByLeastRecentlySeen(drills, lastSeenMap)) {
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
 * Выбирает наиболее релевантный мини-диалог: приоритет у пересечения с активными grammarNodeIds
 * и наименее недавнего просмотра (давно не встречался или ещё не открывался).
 */
export function selectSessionDialogue(
  dialogues: Dialogue[],
  preferredGrammarIds: Set<string>,
  lastSeenMap: Record<string, string> = {}
): Dialogue | null {
  if (dialogues.length === 0) return null;

  const ranked = [...dialogues].sort((a, b) => {
    const overlapA = a.grammarNodeIds.filter((id) => preferredGrammarIds.has(id)).length;
    const overlapB = b.grammarNodeIds.filter((id) => preferredGrammarIds.has(id)).length;
    const matchesA = overlapA > 0 ? 1 : 0;
    const matchesB = overlapB > 0 ? 1 : 0;
    if (matchesA !== matchesB) {
      return matchesB - matchesA;
    }

    const seenA = lastSeenMap[a.id] ? Date.parse(lastSeenMap[a.id]!) : 0;
    const seenB = lastSeenMap[b.id] ? Date.parse(lastSeenMap[b.id]!) : 0;
    if (seenA !== seenB) {
      return seenA - seenB;
    }

    return overlapB - overlapA;
  });

  return ranked[0] ?? null;
}

/**
 * Собирает ежедневную сессию:
 * 1) FSRS-разминка (warmup)
 * 2) Микро-правило (micro_rule)
 * 3) Активный дрилл 5 типов (drill) с ротацией по давности решения
 * 4) Повтор ошибок в хвосте (retry)
 * 5) Контекстный мини-диалог в финале (dialogue)
 */
export function buildDailySession(input: BuildSessionInput): BuiltSession {
  const now = input.now ?? new Date();
  const preset = SESSION_LENGTH_PRESETS[input.sessionLength ?? 'standard'];
  const maxWarmup = input.maxWarmup ?? preset.maxWarmup;
  const maxDrills = input.maxDrills ?? preset.maxDrills;

  const dueCards = selectDueCards(input.cards, now);
  const usedDrillIds = new Set<string>();
  const items: SessionItem[] = [];
  const recencySortedDrills = sortByLeastRecentlySeen(input.drills, input.drillLastSeenMap);

  // 1) FSRS-разминка
  const warmupDrills: DrillTemplate[] = [];
  for (const card of dueCards) {
    if (warmupDrills.length >= maxWarmup) break;
    const match = recencySortedDrills.find((d) => {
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

  // 2) Микро-правило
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

  // 3) Основной дрилл (приоритет недавним/новым с сохранением разнообразия 5 типов)
  const remainingDrills = orderDrillsByTypeVariety(
    input.drills.filter((d) => !usedDrillIds.has(d.id)),
    input.drillLastSeenMap
  ).slice(0, maxDrills);

  remainingDrills.forEach((drill, idx) => {
    items.push({
      uid: `drill-${drill.id}-${idx}`,
      stage: 'drill',
      drill,
      isRetry: false,
    });
  });

  // 4) Финальный мини-диалог
  const activeGrammarIds = new Set(input.grammarNodes.map((g) => g.id));
  if (focusGrammar) {
    activeGrammarIds.add(focusGrammar.id);
  }
  const chosenDialogue = selectSessionDialogue(
    input.dialogues ?? [],
    activeGrammarIds,
    input.lastSeenDialogueIds
  );

  let dialogueCount = 0;
  if (chosenDialogue) {
    items.push({
      uid: `dialogue-${chosenDialogue.id}`,
      stage: 'dialogue',
      dialogue: chosenDialogue,
    });
    dialogueCount = 1;
  }

  return {
    items,
    warmupCount: warmupDrills.length,
    microRuleCount,
    drillCount: remainingDrills.length,
    dialogueCount,
    dueCardsCount: dueCards.length,
  };
}

/**
 * Помещает ошибочно решённое задание в хвост очереди, сохраняя финальный диалог в самом конце.
 */
export function enqueueRetryItem(
  queue: SessionItem[],
  drill: DrillTemplate,
  retryCounter: number
): SessionItem[] {
  const retryItem: SessionItem = {
    uid: `retry-${drill.id}-${retryCounter}`,
    stage: 'retry',
    drill,
    isRetry: true,
  };

  const dialogueIndex = queue.findIndex((item) => item.stage === 'dialogue');
  if (dialogueIndex === -1) {
    return [...queue, retryItem];
  }

  return [...queue.slice(0, dialogueIndex), retryItem, ...queue.slice(dialogueIndex)];
}

/**
 * Собирает точечную сессию только по проблемным drillId из загруженных паков.
 */
export function buildMistakesSession(
  drillIds: string[],
  packs: Array<{ drills: DrillTemplate[] }>,
  options?: { limit?: number }
): BuiltSession {
  const limit = options?.limit ?? 12;
  const drillById = new Map<string, DrillTemplate>();
  for (const pack of packs) {
    for (const drill of pack.drills) {
      drillById.set(drill.id, drill);
    }
  }

  const seen = new Set<string>();
  const selected: DrillTemplate[] = [];
  for (const id of drillIds) {
    if (seen.has(id)) continue;
    const drill = drillById.get(id);
    if (drill) {
      seen.add(id);
      selected.push(drill);
    }
    if (selected.length >= limit) {
      break;
    }
  }

  const items: SessionItem[] = selected.map((drill, idx) => ({
    uid: `mistake-${drill.id}-${idx}`,
    stage: 'drill',
    drill,
    isRetry: false,
  }));

  return {
    items,
    warmupCount: 0,
    microRuleCount: 0,
    drillCount: items.length,
    dialogueCount: 0,
    dueCardsCount: items.length,
  };
}
