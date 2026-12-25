import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PACKS_DIR = resolve(__dirname, '../src/content/packs');
const AUDIO_DIR = resolve(__dirname, '../public/audio');
const MANIFEST_PATH = resolve(AUDIO_DIR, 'manifest.json');

const VOICE_MAP = {
  'en-US': 'en-US-AriaNeural',
  'en-GB': 'en-GB-SoniaNeural',
};

const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const onlyMissing = args.includes('--only-missing');
const accentArg = args.find((a) => a.startsWith('--accent='))?.split('=')[1];
const targetAccents =
  accentArg === 'en-US' || accentArg === 'en-GB' ? [accentArg] : ['en-US', 'en-GB'];

function sanitizeKey(raw) {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function resolveDrillSpeech(drill) {
  switch (drill.type) {
    case 'contrast_cloze': {
      const correct = drill.options.find((o) => o.isCorrect);
      return `${drill.sentenceBefore} ${correct?.text ?? ''} ${drill.sentenceAfter}`
        .replace(/\s+/g, ' ')
        .trim();
    }
    case 'morph_drill':
    case 'micro_translate':
      return drill.canonicalAnswer;
    case 'tile_builder':
      return drill.correctSequence.join(' ');
    case 'error_spotting': {
      const endIndex = drill.errorEndIndex ?? drill.errorIndex;
      return [
        ...drill.tokens.slice(0, drill.errorIndex),
        drill.correctCorrection,
        ...drill.tokens.slice(endIndex + 1),
      ]
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    }
    default:
      return '';
  }
}

function resolveTurnSpeech(turn) {
  if (!turn.gap) return turn.textEn;
  const answer =
    turn.gap.mode === 'choice'
      ? turn.gap.options.find((o) => o.isCorrect)?.text ?? ''
      : turn.gap.canonicalAnswer;
  return turn.textEn.replace('___', answer).replace(/\s+/g, ' ').trim();
}

function collectPhrases() {
  const files = readdirSync(PACKS_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();

  const entries = new Map();
  const add = (key, text, source) => {
    const cleanKey = sanitizeKey(key);
    const cleanText = String(text ?? '').trim();
    if (!cleanKey || !cleanText) return;
    if (!entries.has(cleanKey)) {
      entries.set(cleanKey, { audioKey: cleanKey, text: cleanText, source });
    }
  };

  for (const file of files) {
    const pack = JSON.parse(readFileSync(resolve(PACKS_DIR, file), 'utf8'));

    for (const lex of pack.lexemes ?? []) {
      const baseKey = lex.audioKey ?? `lex-${lex.id}`;
      if (lex.pos === 'verb' && lex.forms?.past && lex.forms?.pastParticiple) {
        add(
          `verb-${lex.id}-forms`,
          `${lex.lemma}. ${lex.forms.past}. ${lex.forms.pastParticiple}.`,
          `${pack.id}:verb-forms`
        );
      }
      add(baseKey, lex.exampleEn, `${pack.id}:lexeme-example`);
    }

    for (const node of pack.grammarNodes ?? []) {
      add(`gram-${node.id}-left`, node.contrast?.left?.exampleEn, `${pack.id}:grammar`);
      add(`gram-${node.id}-right`, node.contrast?.right?.exampleEn, `${pack.id}:grammar`);
      if (node.deepTheory) {
        (node.deepTheory.formsTable ?? []).forEach((row, idx) => {
          add(`gram-${node.id}-form-${idx}`, row.exampleEn, `${pack.id}:grammar-form`);
        });
        (node.deepTheory.minimalPairs ?? []).forEach((pair, idx) => {
          add(`gram-${node.id}-pair-${idx}-left`, pair.leftEn, `${pack.id}:grammar-pair`);
          add(`gram-${node.id}-pair-${idx}-right`, pair.rightEn, `${pack.id}:grammar-pair`);
        });
        (node.deepTheory.annotatedExamples ?? []).forEach((ex, idx) => {
          add(`gram-${node.id}-ex-${idx}`, ex.sentenceEn, `${pack.id}:grammar-example`);
        });
      }
    }

    for (const drill of pack.drills ?? []) {
      add(`drill-${drill.id}`, resolveDrillSpeech(drill), `${pack.id}:drill`);
    }

    for (const dlg of pack.dialogues ?? []) {
      for (const turn of dlg.turns ?? []) {
        const key = turn.audioKey ?? `dlg-${dlg.id}-${turn.id}`;
        add(key, resolveTurnSpeech(turn), `${pack.id}:dialogue`);
      }
    }
  }

  return Array.from(entries.values());
}

function scanExistingKeys(accent) {
  const dir = resolve(AUDIO_DIR, accent);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.mp3'))
    .map((f) => f.slice(0, -4))
    .sort();
}

function writeManifest() {
  mkdirSync(AUDIO_DIR, { recursive: true });
  const manifest = {
    version: 1,
    generatedAt: existsSync(MANIFEST_PATH)
      ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')).generatedAt ?? null
      : null,
    accents: {
      'en-US': scanExistingKeys('en-US'),
      'en-GB': scanExistingKeys('en-GB'),
    },
  };
  if (manifest.accents['en-US'].length > 0 || manifest.accents['en-GB'].length > 0) {
    manifest.generatedAt = new Date().toISOString();
  }
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return manifest;
}

const phrases = collectPhrases();

if (isDryRun) {
  console.log(`[audio:dry-run] Discovered ${phrases.length} phrases across packs.`);
  console.log(`[audio:dry-run] Target accents: ${targetAccents.join(', ')}`);
  console.log(`[audio:dry-run] Total MP3 files to generate: ${phrases.length * targetAccents.length}`);
  console.log('[audio:dry-run] Sample entries:');
  for (const item of phrases.slice(0, 8)) {
    console.log(`  - ${item.audioKey} (${item.source}): "${item.text}"`);
  }
  const manifest = writeManifest();
  console.log(
    `[audio:dry-run] Manifest synced (en-US: ${manifest.accents['en-US'].length}, en-GB: ${manifest.accents['en-GB'].length}). No network requests made.`
  );
  process.exit(0);
}

// Live MP3 generation via edge-tts CLI (mono, 24 kHz, 48 kbps MP3)
let generated = 0;
let skipped = 0;

for (const accent of targetAccents) {
  const voice = VOICE_MAP[accent];
  const outDir = resolve(AUDIO_DIR, accent);
  mkdirSync(outDir, { recursive: true });

  for (const item of phrases) {
    const outPath = resolve(outDir, `${item.audioKey}.mp3`);
    if (onlyMissing && existsSync(outPath)) {
      skipped += 1;
      continue;
    }

    try {
      execFileSync(
        'edge-tts',
        [
          '--voice',
          voice,
          '--text',
          item.text,
          '--write-media',
          outPath,
        ],
        { stdio: 'pipe' }
      );
      generated += 1;
    } catch (err) {
      console.error(
        `[audio:generate] Failed for ${accent}/${item.audioKey}. Ensure edge-tts is installed (pip install edge-tts).`,
        err instanceof Error ? err.message : err
      );
      process.exit(1);
    }
  }
}

const manifest = writeManifest();
console.log(
  `[audio:generate] Done! Generated: ${generated}, skipped: ${skipped}. Manifest: en-US=${manifest.accents['en-US'].length}, en-GB=${manifest.accents['en-GB'].length}`
);
