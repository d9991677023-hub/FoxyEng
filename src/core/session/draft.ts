import { z } from 'zod';
import type { ContentCatalog } from '../../content/loader';
import type { SessionItem } from '../session/builder';

export const SESSION_DRAFT_STORAGE_KEY = 'foxyeng_session_draft_v1';
export const SESSION_DRAFT_TTL_MS = 12 * 60 * 60 * 1000; // 12 часов

export const SessionDraftItemSchema = z.discriminatedUnion('stage', [
  z.object({
    uid: z.string().min(1),
    stage: z.literal('micro_rule'),
    grammarNodeId: z.string().min(1),
  }),
  z.object({
    uid: z.string().min(1),
    stage: z.literal('dialogue'),
    dialogueId: z.string().min(1),
  }),
  z.object({
    uid: z.string().min(1),
    stage: z.enum(['warmup', 'drill', 'retry']),
    drillId: z.string().min(1),
    isRetry: z.boolean(),
  }),
]);

export const SessionDraftSchema = z.object({
  version: z.literal(1),
  mode: z.enum(['daily', 'mistakes']),
  items: z.array(SessionDraftItemSchema).min(1),
  currentIndex: z.number().int().min(0),
  retryCounter: z.number().int().min(0),
  warmupCount: z.number().int().min(0),
  microRuleCount: z.number().int().min(0),
  drillCount: z.number().int().min(0),
  dialogueCount: z.number().int().min(0),
  correctCount: z.number().int().min(0),
  mistakeCount: z.number().int().min(0),
  retriedDrillIds: z.array(z.string()),
  updatedAt: z.string().min(1),
});

export type SessionDraft = z.infer<typeof SessionDraftSchema>;
export type SessionDraftItem = z.infer<typeof SessionDraftItemSchema>;

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage access errors (private browsing, etc.)
  }
  return null;
}

export function toSessionDraftItems(items: SessionItem[]): SessionDraftItem[] {
  return items.map((item) => {
    if (item.stage === 'micro_rule') {
      return {
        uid: item.uid,
        stage: 'micro_rule' as const,
        grammarNodeId: item.grammarNode.id,
      };
    }
    if (item.stage === 'dialogue') {
      return {
        uid: item.uid,
        stage: 'dialogue' as const,
        dialogueId: item.dialogue.id,
      };
    }
    return {
      uid: item.uid,
      stage: item.stage,
      drillId: item.drill.id,
      isRetry: item.isRetry,
    };
  });
}

export function serializeSessionDraft(draft: SessionDraft): string {
  return JSON.stringify(draft);
}

export function parseSessionDraft(
  raw: string | null | undefined,
  now: Date = new Date()
): SessionDraft | null {
  if (!raw) return null;
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return null;
  }

  const parsed = SessionDraftSchema.safeParse(parsedJson);
  if (!parsed.success) return null;

  const draft = parsed.data;
  const updatedMs = Date.parse(draft.updatedAt);
  if (!Number.isFinite(updatedMs)) return null;
  if (now.getTime() - updatedMs > SESSION_DRAFT_TTL_MS) {
    return null;
  }
  if (draft.currentIndex >= draft.items.length) {
    return null;
  }
  return draft;
}

export function saveSessionDraft(draft: SessionDraft, storage?: StorageLike | null): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return;
  try {
    target.setItem(SESSION_DRAFT_STORAGE_KEY, serializeSessionDraft(draft));
  } catch {
    // ignore quota errors
  }
}

export function loadSessionDraft(
  now: Date = new Date(),
  storage?: StorageLike | null
): SessionDraft | null {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return null;
  try {
    const raw = target.getItem(SESSION_DRAFT_STORAGE_KEY);
    const valid = parseSessionDraft(raw, now);
    if (raw && !valid) {
      target.removeItem(SESSION_DRAFT_STORAGE_KEY);
    }
    return valid;
  } catch {
    return null;
  }
}

export function clearSessionDraft(storage?: StorageLike | null): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return;
  try {
    target.removeItem(SESSION_DRAFT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Восстанавливает полные SessionItem из лёгкого черновика и текущего каталога паков.
 */
export function hydrateSessionItems(
  draft: SessionDraft,
  catalog: Pick<ContentCatalog, 'grammarById' | 'drillById' | 'dialogues'>
): { items: SessionItem[]; adjustedIndex: number } | null {
  const dialogueById = new Map(catalog.dialogues.map((d) => [d.id, d]));
  const items: SessionItem[] = [];
  let droppedBeforeCurrent = 0;

  draft.items.forEach((entry, idx) => {
    let hydrated: SessionItem | null = null;
    if (entry.stage === 'micro_rule') {
      const node = catalog.grammarById.get(entry.grammarNodeId);
      if (node) {
        hydrated = { uid: entry.uid, stage: 'micro_rule', grammarNode: node };
      }
    } else if (entry.stage === 'dialogue') {
      const dlg = dialogueById.get(entry.dialogueId);
      if (dlg) {
        hydrated = { uid: entry.uid, stage: 'dialogue', dialogue: dlg };
      }
    } else {
      const drill = catalog.drillById.get(entry.drillId);
      if (drill) {
        hydrated = {
          uid: entry.uid,
          stage: entry.stage,
          drill,
          isRetry: entry.isRetry,
        };
      }
    }

    if (hydrated) {
      items.push(hydrated);
    } else if (idx < draft.currentIndex) {
      droppedBeforeCurrent += 1;
    }
  });

  const adjustedIndex = Math.max(0, draft.currentIndex - droppedBeforeCurrent);
  if (items.length === 0 || adjustedIndex >= items.length) {
    return null;
  }

  return { items, adjustedIndex };
}
