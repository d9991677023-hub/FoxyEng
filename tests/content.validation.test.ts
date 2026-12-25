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

  it('automatically discovers and validates every JSON pack in src/content/packs/', () => {
    const entries = readAllPacksFromDisk();
    expect(entries.length).toBeGreaterThanOrEqual(2);

    const validatedPacks: ContentPack[] = entries.map(({ raw }) => validateContentPack(raw));
    // Verify global uniqueness of grammarNodes, lexemes, and drills IDs across all packs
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
    }
  });

  it('meets Sprint 1A volume and coverage requirements for core-tenses-a2', async () => {
    const pack = await loadPackById('core-tenses-a2');
    expect(pack.grammarNodes.length).toBeGreaterThanOrEqual(2);
    expect(pack.lexemes.length).toBeGreaterThanOrEqual(10);
    expect(pack.drills.length).toBeGreaterThanOrEqual(16);

    const counts = new Map<DrillType, number>();
    for (const drill of pack.drills) {
      counts.set(drill.type, (counts.get(drill.type) ?? 0) + 1);
    }
    for (const type of [
      'contrast_cloze',
      'morph_drill',
      'tile_builder',
      'error_spotting',
      'micro_translate',
    ] as const) {
      expect(counts.get(type) ?? 0, `Missing drills for ${type}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('meets Sprint 1A volume and required grammar nodes for future-forms-a2-b1', async () => {
    const pack = await loadPackById('future-forms-a2-b1');
    const grammarIds = pack.grammarNodes.map((n) => n.id);
    expect(grammarIds).toContain('gram_future_will_vs_going_to');
    expect(grammarIds).toContain('gram_future_arrangements_pc_vs_going_to');
    expect(pack.lexemes.length).toBeGreaterThanOrEqual(8);
    expect(pack.drills.length).toBeGreaterThanOrEqual(15);

    const counts = new Map<DrillType, number>();
    for (const drill of pack.drills) {
      counts.set(drill.type, (counts.get(drill.type) ?? 0) + 1);
    }
    for (const type of [
      'contrast_cloze',
      'morph_drill',
      'tile_builder',
      'error_spotting',
      'micro_translate',
    ] as const) {
      expect(counts.get(type) ?? 0, `Missing drills for ${type}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps PACK_REGISTRY synchronized with all JSON files on disk and caches loads', async () => {
    const diskIds = readAllPacksFromDisk()
      .map(({ raw }) => validateContentPack(raw).id)
      .sort();
    const registryIds = PACK_REGISTRY.map((p) => p.packId).sort();
    expect(registryIds).toEqual(diskIds);

    const first = await loadPackById('future-forms-a2-b1');
    const second = await loadPackById('future-forms-a2-b1');
    expect(second).toBe(first);

    const catalog = await loadAllPacks();
    expect(catalog.packs.length).toBe(diskIds.length);
  });

  it('detects global ID collisions across packs', async () => {
    const core = await loadPackById('core-tenses-a2');
    const future = structuredClone(await loadPackById('future-forms-a2-b1'));
    const collidingLexeme = future.lexemes[0];
    if (collidingLexeme && core.lexemes[0]) {
      collidingLexeme.id = core.lexemes[0].id;
    }
    expect(() => validatePackCollection([core, future])).toThrow(/Коллизия lexeme\.id/);
  });

  it('fails when a drill references a missing grammarNodeId or lexemeId', () => {
    const rawPack = structuredClone(readAllPacksFromDisk()[0]?.raw) as {
      drills: Array<{ grammarNodeId: string; lexemeIds: string[] }>;
    };
    const first = rawPack.drills[0];
    expect(first).toBeDefined();
    if (first) {
      first.grammarNodeId = 'non-existent-node';
    }
    expect(() => validateContentPack(rawPack)).toThrow(/grammarNodeId/);

    const rawPack2 = structuredClone(readAllPacksFromDisk()[0]?.raw) as {
      drills: Array<{ lexemeIds: string[] }>;
    };
    const first2 = rawPack2.drills[0];
    if (first2) {
      first2.lexemeIds = ['missing-lexeme'];
    }
    expect(() => validateContentPack(rawPack2)).toThrow(/lexemeId/);
  });

  it('fails when contrast_cloze does not have exactly one correct option', () => {
    const rawPack = structuredClone(readAllPacksFromDisk()[0]?.raw) as {
      drills: Array<{ type: string; options?: Array<{ isCorrect: boolean }> }>;
    };
    const cloze = rawPack.drills.find((d) => d.type === 'contrast_cloze');
    expect(cloze?.options).toBeDefined();
    if (cloze?.options) {
      for (const opt of cloze.options) {
        opt.isCorrect = true;
      }
    }
    expect(() => validateContentPack(rawPack)).toThrow();
  });
});
