import { mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const INPUT_DIR = resolve(__dirname, '../assets-raw/mascot');
const OUTPUT_DIR = resolve(__dirname, '../src/assets/mascot');

const MOODS = ['idle', 'happy', 'oops', 'thinking', 'celebrate'];
const MAX_SIDE = 512;
const WEBP_QUALITY = 84;
const MAX_SIZE_BYTES = 80 * 1024;

mkdirSync(OUTPUT_DIR, { recursive: true });

let hasOversized = false;

for (const mood of MOODS) {
  const inputPath = resolve(INPUT_DIR, `${mood}.png`);
  const outputPath = resolve(OUTPUT_DIR, `${mood}.webp`);

  // Ensure alpha edge trim only clips empty transparent padding without eating fur highlights.
  const info = await sharp(inputPath)
    .ensureAlpha()
    .trim({ threshold: 10 })
    .resize(MAX_SIDE, MAX_SIDE, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({
      quality: WEBP_QUALITY,
      alphaQuality: 90,
      effort: 6,
    })
    .toFile(outputPath);

  const bytes = statSync(outputPath).size;
  const kb = (bytes / 1024).toFixed(1);
  const status = bytes < MAX_SIZE_BYTES ? 'OK' : 'EXCEEDS 80KB';
  if (bytes >= MAX_SIZE_BYTES) {
    hasOversized = true;
  }

  console.log(`${mood}.webp: ${info.width}x${info.height}, ${kb} KB (${bytes} bytes) [${status}]`);
}

if (hasOversized) {
  console.error('Warning: at least one WebP mascot file exceeded 80 KB.');
  process.exitCode = 1;
}
