import type { ContentPack, GrammarNode, Lexeme } from '../../content/schemas';
import { formatIntervalRu, makeCardId, type StoredCard } from '../fsrs/scheduler';

export type VocabularyExportFormat = 'anki_tsv' | 'csv';
export type VocabularyExportFilter = 'all' | 'studied' | 'difficult' | 'irregular_verbs';
export type CsvDelimiter = ',' | ';';

export interface VocabularyExportOptions {
  format: VocabularyExportFormat;
  filter: VocabularyExportFilter;
  csvDelimiter?: CsvDelimiter;
  includeAudioTags?: boolean;
  includeGrammarCards?: boolean;
  now?: Date;
}

export interface ExportRow {
  front: string;
  back: string;
  grammarPattern: string;
  audio: string;
  fsrsInfo: string;
  tags: string;
}

export interface VocabularyExportResult {
  content: string;
  filename: string;
  mimeType: string;
  rowCount: number;
  previewRows: ExportRow[];
}

const STATE_LABELS: Record<number, string> = {
  0: 'New',
  1: 'Learning',
  2: 'Review',
  3: 'Relearning',
};

function sanitizeTagSegment(raw: string): string {
  return raw.trim().replace(/\s+/g, '_').replace(/[^\p{L}\p{N}_-]+/gu, '');
}

function escapeCsvCell(value: string, delimiter: CsvDelimiter): string {
  const needsQuotes =
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r') ||
    value.includes(delimiter);
  const escaped = value.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

function escapeTsvCell(value: string): string {
  return value.replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

interface DeduplicatedLexeme {
  lexeme: Lexeme;
  aliasIds: string[];
}

function collectDeduplicatedLexemes(packs: ContentPack[]): DeduplicatedLexeme[] {
  const byLemma = new Map<string, DeduplicatedLexeme>();
  for (const pack of packs) {
    for (const lex of pack.lexemes) {
      const key = lex.lemma.toLowerCase();
      const prev = byLemma.get(key);
      if (!prev) {
        byLemma.set(key, { lexeme: lex, aliasIds: [lex.id] });
        continue;
      }
      if (!prev.aliasIds.includes(lex.id)) {
        prev.aliasIds.push(lex.id);
      }
      const prevScore =
        (prev.lexeme.verbPattern ? 3 : 0) + (prev.lexeme.collocations?.length ?? 0);
      const nextScore = (lex.verbPattern ? 3 : 0) + (lex.collocations?.length ?? 0);
      if (nextScore > prevScore) {
        prev.lexeme = lex;
      }
    }
  }
  return Array.from(byLemma.values()).sort((a, b) => a.lexeme.lemma.localeCompare(b.lexeme.lemma));
}

function resolveCardForLexeme(
  entry: DeduplicatedLexeme,
  cardById: Map<string, StoredCard>
): StoredCard | undefined {
  let best: StoredCard | undefined;
  for (const id of entry.aliasIds) {
    const candidate = cardById.get(makeCardId('lexeme', id));
    if (!candidate) continue;
    if (!best || candidate.reps > best.reps || candidate.lapses > best.lapses) {
      best = candidate;
    }
  }
  return best;
}

function formatFsrsInfo(card: StoredCard | undefined, now: Date): string {
  if (!card) return 'New';
  const stateLabel = STATE_LABELS[card.state] ?? 'New';
  if (card.state === 0) return 'New';
  const interval = formatIntervalRu(new Date(card.due), now);
  return `${stateLabel} | interval: ${interval} | lapses: ${card.lapses}`;
}

function buildLexemeRow(
  lex: Lexeme,
  card: StoredCard | undefined,
  includeAudioTags: boolean,
  isHtml: boolean,
  now: Date
): ExportRow {
  const ipa = lex.ipa ?? lex.transcription ?? '';
  const hasForms = lex.forms?.past && lex.forms?.pastParticiple;
  const audioKey = hasForms ? `verb-${lex.id}-forms` : (lex.audioKey ?? `lex-${lex.id}`);

  const formsText = hasForms
    ? `${lex.lemma} - ${lex.forms!.past} - ${lex.forms!.pastParticiple}`
    : lex.lemma;

  const front = isHtml
    ? `<b>${escapeHtml(lex.lemma)}</b>${ipa ? ` <small>${escapeHtml(ipa)}</small>` : ''}${
        hasForms ? `<br>${escapeHtml(formsText)}` : ''
      }`
    : `${lex.lemma}${ipa ? ` ${ipa}` : ''}${hasForms ? ` (${formsText})` : ''}`;

  const collocationsText =
    lex.collocations && lex.collocations.length > 0
      ? lex.collocations.join(', ')
      : '';

  const back = isHtml
    ? `${escapeHtml(lex.translationRu)}${
        collocationsText ? `<br><i>${escapeHtml(collocationsText)}</i>` : ''
      }<br>${escapeHtml(lex.exampleEn)} — ${escapeHtml(lex.exampleRu)}`
    : `${lex.translationRu}${collocationsText ? ` | ${collocationsText}` : ''} | ${lex.exampleEn} — ${lex.exampleRu}`;

  const tagParts = ['FoxyEng', sanitizeTagSegment(lex.cefr), sanitizeTagSegment(lex.pos)];
  if (lex.verbPattern) {
    tagParts.push(sanitizeTagSegment(lex.verbPattern));
  }

  return {
    front,
    back,
    grammarPattern: lex.verbPattern ?? '',
    audio: includeAudioTags ? `[sound:${audioKey}.mp3]` : '',
    fsrsInfo: formatFsrsInfo(card, now),
    tags: tagParts.filter(Boolean).join('::'),
  };
}

function buildGrammarRow(
  node: GrammarNode,
  card: StoredCard | undefined,
  includeAudioTags: boolean,
  isHtml: boolean,
  now: Date
): ExportRow {
  const front = isHtml
    ? `<b>${escapeHtml(node.title)}</b><br><code>${escapeHtml(node.formula)}</code>`
    : `${node.title} (${node.formula})`;

  const back = isHtml
    ? `${escapeHtml(node.summaryRu)}<br><b>Trap:</b> ${escapeHtml(node.ruTrap)}<br>${escapeHtml(
        node.contrast.left.exampleEn
      )}<br>${escapeHtml(node.contrast.right.exampleEn)}`
    : `${node.summaryRu} | Trap: ${node.ruTrap} | ${node.contrast.left.exampleEn} / ${node.contrast.right.exampleEn}`;

  return {
    front,
    back,
    grammarPattern: node.formula,
    audio: includeAudioTags ? `[sound:gram-${node.id}-left.mp3]` : '',
    fsrsInfo: formatFsrsInfo(card, now),
    tags: ['FoxyEng', sanitizeTagSegment(node.cefr), 'grammar'].join('::'),
  };
}

/**
 * Собирает и сериализует личный словарь (и опционально грамматические правила)
 * в Anki TSV (Anki 2.1.54+) или универсальный CSV (UTF-8 BOM, RFC 4180).
 */
export function buildVocabularyExport(
  packs: ContentPack[],
  cards: StoredCard[],
  options: VocabularyExportOptions
): VocabularyExportResult {
  const now = options.now ?? new Date();
  const isHtml = options.format === 'anki_tsv';
  const includeAudioTags = Boolean(options.includeAudioTags);
  const includeGrammarCards = Boolean(options.includeGrammarCards);
  const delimiter: CsvDelimiter = options.csvDelimiter ?? ',';

  const cardById = new Map(cards.map((c) => [c.id, c]));
  const lexemes = collectDeduplicatedLexemes(packs);

  const filteredLexemes = lexemes.filter((entry) => {
    const lex = entry.lexeme;
    const card = resolveCardForLexeme(entry, cardById);
    switch (options.filter) {
      case 'all':
        return true;
      case 'studied':
        return Boolean(card && card.reps > 0);
      case 'difficult':
        return Boolean(card && (card.lapses > 0 || (card.reps > 0 && card.stability < 3)));
      case 'irregular_verbs':
        return Boolean(
          lex.pos === 'verb' &&
            (lex.verbPattern || lex.tags.includes('irregular')) &&
            lex.forms?.past &&
            lex.forms?.pastParticiple
        );
    }
  });

  const rows: ExportRow[] = filteredLexemes.map((entry) =>
    buildLexemeRow(entry.lexeme, resolveCardForLexeme(entry, cardById), includeAudioTags, isHtml, now)
  );

  if (includeGrammarCards) {
    for (const pack of packs) {
      for (const node of pack.grammarNodes) {
        rows.push(
          buildGrammarRow(
            node,
            cardById.get(makeCardId('grammar', node.id)),
            includeAudioTags,
            isHtml,
            now
          )
        );
      }
    }
  }

  const dateStamp = now.toISOString().slice(0, 10);

  if (options.format === 'anki_tsv') {
    const headers = ['#separator:tab', '#html:true', '#tags column:6'];
    const lines = rows.map((row) =>
      [row.front, row.back, row.grammarPattern, row.audio, row.fsrsInfo, row.tags]
        .map(escapeTsvCell)
        .join('\t')
    );
    return {
      content: [...headers, ...lines].join('\n'),
      filename: `foxyeng-anki-${options.filter}-${dateStamp}.txt`,
      mimeType: 'text/tab-separated-values;charset=utf-8',
      rowCount: rows.length,
      previewRows: rows.slice(0, 3),
    };
  }

  const csvHeader = ['Front', 'Back', 'GrammarPattern', 'Audio', 'FSRS_Info', 'Tags']
    .map((h) => escapeCsvCell(h, delimiter))
    .join(delimiter);
  const csvLines = rows.map((row) =>
    [row.front, row.back, row.grammarPattern, row.audio, row.fsrsInfo, row.tags]
      .map((cell) => escapeCsvCell(cell, delimiter))
      .join(delimiter)
  );

  return {
    content: `\uFEFF${[csvHeader, ...csvLines].join('\r\n')}`,
    filename: `foxyeng-vocab-${options.filter}-${dateStamp}.csv`,
    mimeType: 'text/csv;charset=utf-8',
    rowCount: rows.length,
    previewRows: rows.slice(0, 3),
  };
}

export function triggerTextFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
