import {
  ContentPackSchema,
  type ContentPack,
  type Dialogue,
  type DrillTemplate,
  type GrammarNode,
  type Lexeme,
} from './schemas';
import { DEFAULT_PACK_IDS, getPackRegistryEntry, PACK_REGISTRY } from './registry';

export interface ContentCatalog {
  packs: ContentPack[];
  grammarNodes: GrammarNode[];
  lexemes: Lexeme[];
  drills: DrillTemplate[];
  dialogues: Dialogue[];
  grammarById: Map<string, GrammarNode>;
  lexemeById: Map<string, Lexeme>;
  drillById: Map<string, DrillTemplate>;
  dialogueById: Map<string, Dialogue>;
}

/**
 * Проверяет Zod-схему пака и ссылочную целостность всех ID внутри него (включая dialogues).
 */
export function validateContentPack(rawPack: unknown): ContentPack {
  const parsed = ContentPackSchema.safeParse(rawPack);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Ошибка валидации контент-пака: ${details}`);
  }

  const pack = parsed.data;
  const issues: string[] = [];

  const grammarIds = new Set<string>();
  for (const node of pack.grammarNodes) {
    if (grammarIds.has(node.id)) {
      issues.push(`Дубликат grammarNode.id: "${node.id}"`);
    }
    grammarIds.add(node.id);
  }

  const lexemeIds = new Set<string>();
  for (const lexeme of pack.lexemes) {
    if (lexemeIds.has(lexeme.id)) {
      issues.push(`Дубликат lexeme.id: "${lexeme.id}"`);
    }
    lexemeIds.add(lexeme.id);
  }

  const drillIds = new Set<string>();
  for (const drill of pack.drills) {
    if (drillIds.has(drill.id)) {
      issues.push(`Дубликат drill.id: "${drill.id}"`);
    }
    drillIds.add(drill.id);

    if (!grammarIds.has(drill.grammarNodeId)) {
      issues.push(
        `Упражнение "${drill.id}" ссылается на несуществующий grammarNodeId: "${drill.grammarNodeId}"`
      );
    }

    for (const lexemeId of drill.lexemeIds) {
      if (!lexemeIds.has(lexemeId)) {
        issues.push(
          `Упражнение "${drill.id}" ссылается на несуществующий lexemeId: "${lexemeId}"`
        );
      }
    }
  }

  const dialogueIds = new Set<string>();
  for (const dialogue of pack.dialogues) {
    if (dialogueIds.has(dialogue.id)) {
      issues.push(`Дубликат dialogue.id: "${dialogue.id}"`);
    }
    dialogueIds.add(dialogue.id);

    const turnIds = new Set<string>();
    for (const turn of dialogue.turns) {
      if (turnIds.has(turn.id)) {
        issues.push(`Дубликат turn.id "${turn.id}" в диалоге "${dialogue.id}"`);
      }
      turnIds.add(turn.id);
    }

    for (const grammarNodeId of dialogue.grammarNodeIds) {
      if (!grammarIds.has(grammarNodeId)) {
        issues.push(
          `Диалог "${dialogue.id}" ссылается на несуществующий grammarNodeId: "${grammarNodeId}"`
        );
      }
    }

    for (const lexemeId of dialogue.lexemeIds) {
      if (!lexemeIds.has(lexemeId)) {
        issues.push(
          `Диалог "${dialogue.id}" ссылается на несуществующий lexemeId: "${lexemeId}"`
        );
      }
    }
  }

  if (issues.length > 0) {
    throw new Error(`Нарушена целостность пака "${pack.id}": ${issues.join('; ')}`);
  }

  return pack;
}

/**
 * Проверяет глобальную уникальность id у grammarNodes, lexemes, drills и dialogues между всеми паками.
 */
export function validatePackCollection(packs: ContentPack[]): void {
  const grammarOwner = new Map<string, string>();
  const lexemeOwner = new Map<string, string>();
  const drillOwner = new Map<string, string>();
  const dialogueOwner = new Map<string, string>();
  const issues: string[] = [];

  for (const pack of packs) {
    for (const node of pack.grammarNodes) {
      const prev = grammarOwner.get(node.id);
      if (prev) {
        issues.push(`Коллизия grammarNode.id "${node.id}" между "${prev}" и "${pack.id}"`);
      } else {
        grammarOwner.set(node.id, pack.id);
      }
    }

    for (const lexeme of pack.lexemes) {
      const prev = lexemeOwner.get(lexeme.id);
      if (prev) {
        issues.push(`Коллизия lexeme.id "${lexeme.id}" между "${prev}" и "${pack.id}"`);
      } else {
        lexemeOwner.set(lexeme.id, pack.id);
      }
    }

    for (const drill of pack.drills) {
      const prev = drillOwner.get(drill.id);
      if (prev) {
        issues.push(`Коллизия drill.id "${drill.id}" между "${prev}" и "${pack.id}"`);
      } else {
        drillOwner.set(drill.id, pack.id);
      }
    }

    for (const dialogue of pack.dialogues) {
      const prev = dialogueOwner.get(dialogue.id);
      if (prev) {
        issues.push(`Коллизия dialogue.id "${dialogue.id}" между "${prev}" и "${pack.id}"`);
      } else {
        dialogueOwner.set(dialogue.id, pack.id);
      }
    }
  }

  if (issues.length > 0) {
    throw new Error(`Обнаружены коллизии ID между контент-паками: ${issues.join('; ')}`);
  }
}

export function buildCatalog(packs: ContentPack[]): ContentCatalog {
  validatePackCollection(packs);

  const grammarNodes: GrammarNode[] = [];
  const lexemes: Lexeme[] = [];
  const drills: DrillTemplate[] = [];
  const dialogues: Dialogue[] = [];
  const grammarById = new Map<string, GrammarNode>();
  const lexemeById = new Map<string, Lexeme>();
  const drillById = new Map<string, DrillTemplate>();
  const dialogueById = new Map<string, Dialogue>();

  for (const pack of packs) {
    for (const node of pack.grammarNodes) {
      grammarNodes.push(node);
      grammarById.set(node.id, node);
    }
    for (const lexeme of pack.lexemes) {
      lexemes.push(lexeme);
      lexemeById.set(lexeme.id, lexeme);
    }
    for (const drill of pack.drills) {
      drills.push(drill);
      drillById.set(drill.id, drill);
    }
    for (const dialogue of pack.dialogues) {
      dialogues.push(dialogue);
      dialogueById.set(dialogue.id, dialogue);
    }
  }

  return {
    packs,
    grammarNodes,
    lexemes,
    drills,
    dialogues,
    grammarById,
    lexemeById,
    drillById,
    dialogueById,
  };
}

export function createEmptyCatalog(): ContentCatalog {
  return {
    packs: [],
    grammarNodes: [],
    lexemes: [],
    drills: [],
    dialogues: [],
    grammarById: new Map(),
    lexemeById: new Map(),
    drillById: new Map(),
    dialogueById: new Map(),
  };
}

const packCache = new Map<string, ContentPack>();

export async function loadPackById(packId: string): Promise<ContentPack> {
  const cached = packCache.get(packId);
  if (cached) {
    return cached;
  }

  const entry = getPackRegistryEntry(packId);
  if (!entry) {
    throw new Error(`Неизвестный контент-пак: "${packId}"`);
  }

  const mod = await entry.load();
  const validated = validateContentPack(mod.default);
  if (validated.id !== entry.packId) {
    throw new Error(
      `ID внутри JSON-пака ("${validated.id}") не совпадает с реестром ("${entry.packId}")`
    );
  }

  packCache.set(packId, validated);
  return validated;
}

export async function loadPacks(
  packIds: readonly string[] = DEFAULT_PACK_IDS
): Promise<ContentCatalog> {
  const validIds = packIds.filter((id) => Boolean(getPackRegistryEntry(id)));
  const resolvedIds = validIds.length > 0 ? validIds : DEFAULT_PACK_IDS;
  const loaded = await Promise.all(resolvedIds.map((id) => loadPackById(id)));
  return buildCatalog(loaded);
}

export async function loadAllPacks(): Promise<ContentCatalog> {
  return loadPacks(PACK_REGISTRY.map((entry) => entry.packId));
}

export function clearContentCache(): void {
  packCache.clear();
}
