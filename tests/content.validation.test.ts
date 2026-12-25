import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearContentCache,
  loadAllPacks,
  loadPackById,
  validateContentPack,
  validatePackCollection,
} from '../src/content/loader';
import { PACK_REGISTRY } from '../src/content/registry';
import type { ContentPack, DrillType } from '../src/content/schemas';

const PACKS_DIR = resolve(process.cwd(), 'src/content/packs');

function readAllPacksFromDisk(): Array<{ file: string; raw: unknown }> {
  const files = readdirSync(PACKS_DIR)
    .filter((name) => name.endsWith('.json'))
    .sort();
  return files.map((file) => ({
    file,
    raw: JSON.parse(readFileSync(resolve(PACKS_DIR, file), 'utf8')) as unknown,
  }));
}

describe('content packs validation & global ID uniqueness', () => {
  beforeEach(() => {
    clearContentCache();
  });

  it('automatically discovers and validates all 4 JSON packs including dialogues and global ID uniqueness', () => {
    const entries = readAllPacksFromDisk();
    expect(entries.length).toBeGreaterThanOrEqual(4);

    const validatedPacks: ContentPack[] = entries.map(({ raw }) => validateContentPack(raw));
    expect(() => validatePackCollection(validatedPacks)).not.toThrow();

    for (const pack of validatedPacks) {
      const grammarIds = new Set(pack.grammarNodes.map((n) => n.id));
      const lexemeIds = new Set(pack.lexemes.map((l) => l.id));

      for (const node of pack.grammarNodes) {
        expect(node.formula.trim().length).toBeGreaterThan(0);
        expect(node.markers.length).toBeGreaterThan(0);
        expect(node.ruTrap.trim().length).toBeGreaterThan(0);
      }

      for (const drill of pack.drills) {
        expect(grammarIds.has(drill.grammarNodeId)).toBe(true);
        for (const lexId of drill.lexemeIds) {
          expect(lexemeIds.has(lexId)).toBe(true);
        }
        if (drill.type === 'contrast_cloze') {
          for (const opt of drill.options) {
            expect(
              /^Верно!/i.test(opt.explanationRu),
              `Option explanation in ${drill.id} should not start with "Верно!"`
            ).toBe(false);
          }
        }
      }

      for (const dlg of pack.dialogues) {
        for (const gId of dlg.grammarNodeIds) {
          expect(grammarIds.has(gId)).toBe(true);
        }
        for (const lId of dlg.lexemeIds) {
          expect(lexemeIds.has(lId)).toBe(true);
        }
      }
    }
  });

  it('meets volume and dialogue requirements for core-tenses-a2 and future-forms-a2-b1', async () => {
    const core = await loadPackById('core-tenses-a2');
    expect(core.lexemes.length).toBeGreaterThanOrEqual(10);
    expect(core.drills.length).toBeGreaterThanOrEqual(16);
    expect(core.dialogues.length).toBeGreaterThanOrEqual(1);

    const future = await loadPackById('future-forms-a2-b1');
    expect(future.grammarNodes.map((n) => n.id)).toContain('gram_future_will_vs_going_to');
    expect(future.grammarNodes.map((n) => n.id)).toContain(
      'gram_future_arrangements_pc_vs_going_to'
    );
    expect(future.lexemes.length).toBeGreaterThanOrEqual(8);
    expect(future.drills.length).toBeGreaterThanOrEqual(15);
    expect(future.dialogues.length).toBeGreaterThanOrEqual(1);
  });

  it('meets Sprint 2 requirements for b1-conditionals-passive and irregular-verbs-core', async () => {
    const b1 = await loadPackById('b1-conditionals-passive');
    expect(b1.level).toBe('B1');
    expect(b1.grammarNodes.map((n) => n.id)).toContain('gram_b1_first_vs_second_conditional');
    expect(b1.grammarNodes.map((n) => n.id)).toContain('gram_b1_passive_present_past');
    expect(b1.lexemes.length).toBeGreaterThanOrEqual(10);
    expect(b1.drills.length).toBeGreaterThanOrEqual(16);
    expect(b1.dialogues.length).toBe(2);

    const counts = new Map<DrillType, number>();
    for (const drill of b1.drills) {
      counts.set(drill.type, (counts.get(drill.type) ?? 0) + 1);
    }
    for (const type of [
      'contrast_cloze',
      'morph_drill',
      'tile_builder',
      'error_spotting',
      'micro_translate',
    ] as const) {
      expect(counts.get(type) ?? 0, `Missing B1 drills for ${type}`).toBeGreaterThanOrEqual(3);
    }

    const verbsPack = await loadPackById('irregular-verbs-core');
    expect(verbsPack.lexemes.length).toBe(40);
  });

  it('keeps PACK_REGISTRY synchronized with all JSON files on disk and caches loads', async () => {
    const diskIds = readAllPacksFromDisk()
      .map(({ raw }) => validateContentPack(raw).id)
      .sort();
    const registryIds = PACK_REGISTRY.map((p) => p.packId).sort();
    expect(registryIds).toEqual(diskIds);

    const first = await loadPackById('b1-conditionals-passive');
    const second = await loadPackById('b1-conditionals-passive');
    expect(second).toBe(first);

    const catalog = await loadAllPacks();
    expect(catalog.packs.length).toBe(diskIds.length);
  });

  it('detects global ID collisions across packs including dialogues', async () => {
    const core = await loadPackById('core-tenses-a2');
    const future = structuredClone(await loadPackById('future-forms-a2-b1'));
    if (future.dialogues[0] && core.dialogues[0]) {
      future.dialogues[0].id = core.dialogues[0].id;
    }
    expect(() => validatePackCollection([core, future])).toThrow(/Коллизия dialogue\.id/);
  });

  it('fails when a drill or dialogue references a missing grammarNodeId or lexemeId', () => {
    const rawPack = structuredClone(readAllPacksFromDisk()[0]?.raw) as {
      drills: Array<{ grammarNodeId: string }>;
      dialogues: Array<{ lexemeIds: string[] }>;
    };
    const first = rawPack.drills[0];
    if (first) {
      first.grammarNodeId = 'non-existent-node';
    }
    expect(() => validateContentPack(rawPack)).toThrow(/grammarNodeId/);

    const rawPack2 = structuredClone(readAllPacksFromDisk()[0]?.raw) as {
      dialogues: Array<{ lexemeIds: string[] }>;
    };
    const dlg = rawPack2.dialogues[0];
    if (dlg) {
      dlg.lexemeIds = ['missing-lexeme'];
    }
    expect(() => validateContentPack(rawPack2)).toThrow(/lexemeId/);
  });
});
