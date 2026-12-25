import { describe, expect, it } from 'vitest';
import { loadAllPacks } from '../src/content/loader';
import type { ContentPack } from '../src/content/schemas';
import { buildVocabularyExport } from '../src/core/export/vocabularyExport';
import { createNewStoredCard, reviewStoredCard, type StoredCard } from '../src/core/fsrs/scheduler';

describe('vocabularyExport (Anki TSV & Excel CSV)', () => {
  const now = new Date('2026-12-25T12:00:00.000Z');

  it('emits Anki 2.1.54+ headers, HTML formatting, sound tags, and space-free tags', async () => {
    const catalog = await loadAllPacks();
    const res = buildVocabularyExport(catalog.packs, [], {
      format: 'anki_tsv',
      filter: 'irregular_verbs',
      includeAudioTags: true,
      includeGrammarCards: false,
      now,
    });

    const lines = res.content.split('\n');
    expect(lines[0]).toBe('#separator:tab');
    expect(lines[1]).toBe('#html:true');
    expect(lines[2]).toBe('#tags column:6');
    expect(res.rowCount).toBeGreaterThanOrEqual(40);

    const firstRowCols = lines[3]!.split('\t');
    expect(firstRowCols.length).toBe(6);
    expect(firstRowCols[0]).toContain('<b>');
    expect(firstRowCols[3]).toMatch(/^\[sound:.+\.mp3\]$/);
    expect(firstRowCols[5]).toMatch(/^FoxyEng::/);
    expect(firstRowCols[5]).not.toContain(' ');
  });

  it('emits UTF-8 BOM CSV with RFC 4180 escaping for quotes, commas, and newlines', () => {
    const pack: ContentPack = {
      id: 'escape-test',
      version: '1.0.0',
      title: 'Test',
      descriptionRu: 'Test',
      level: 'A2',
      grammarNodes: [
        {
          id: 'g-esc',
          title: 'Test "Rule", one',
          cefr: 'A2',
          summaryRu: 'Line 1\nLine 2',
          formula: 'A + B',
          markers: ['m'],
          ruTrap: 'Trap, "quoted"',
          contrast: {
            left: { label: 'L', formula: 'L', usageRu: 'L', exampleEn: 'Ex 1', exampleRu: 'Пр 1' },
            right: { label: 'R', formula: 'R', usageRu: 'R', exampleEn: 'Ex 2', exampleRu: 'Пр 2' },
          },
          signalWords: { left: ['a'], right: ['b'] },
          ruleStepsRu: ['s1'],
          pitfalls: [],
        },
      ],
      lexemes: [
        {
          id: 'say-test',
          lemma: 'say',
          pos: 'verb',
          translationRu: 'сказать, "ответить"',
          forms: { past: 'said', pastParticiple: 'said' },
          exampleEn: 'He said, "Hello\nworld!"',
          exampleRu: 'Он сказал: "Привет!"',
          cefr: 'A1',
          tags: ['irregular'],
        },
      ],
      drills: [
        {
          id: 'd-esc',
          type: 'micro_translate',
          grammarNodeId: 'g-esc',
          lexemeIds: ['say-test'],
          difficulty: 1,
          promptRu: 'p',
          sourceRu: 's',
          canonicalAnswer: 'a',
          acceptedAnswers: ['a'],
          explanationRu: 'e',
        },
      ],
      dialogues: [],
    };

    const res = buildVocabularyExport([pack], [], {
      format: 'csv',
      filter: 'all',
      csvDelimiter: ',',
      includeAudioTags: false,
      includeGrammarCards: true,
      now,
    });

    expect(res.content.startsWith('\uFEFF')).toBe(true);
    expect(res.rowCount).toBe(2); // 1 lexeme + 1 grammar card
    expect(res.content).toContain(
      '"сказать, ""ответить"" | He said, ""Hello\nworld!"" — Он сказал: ""Привет!"""'
    );
    expect(res.content).toContain('"Test ""Rule"", one (A + B)"');
  });

  it('applies all 4 filters (all, studied, difficult, irregular_verbs)', async () => {
    const catalog = await loadAllPacks();
    const goCard = reviewStoredCard(createNewStoredCard('lexeme', 'go', now), 'good', now).card;
    const hardCard: StoredCard = {
      ...reviewStoredCard(createNewStoredCard('lexeme', 'work', now), 'again', now).card,
      lapses: 2,
      stability: 0.8,
    };

    const allRes = buildVocabularyExport(catalog.packs, [goCard, hardCard], {
      format: 'csv',
      filter: 'all',
      now,
    });
    const studiedRes = buildVocabularyExport(catalog.packs, [goCard, hardCard], {
      format: 'csv',
      filter: 'studied',
      now,
    });
    const difficultRes = buildVocabularyExport(catalog.packs, [goCard, hardCard], {
      format: 'csv',
      filter: 'difficult',
      now,
    });
    const irregularRes = buildVocabularyExport(catalog.packs, [goCard, hardCard], {
      format: 'csv',
      filter: 'irregular_verbs',
      now,
    });

    expect(studiedRes.rowCount).toBe(2);
    expect(difficultRes.rowCount).toBe(2); // both low stability / lapse
    expect(allRes.rowCount).toBeGreaterThan(irregularRes.rowCount);
    expect(irregularRes.rowCount).toBeGreaterThanOrEqual(40);
  });
});
