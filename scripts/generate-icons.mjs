import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SOURCE_ICON = resolve(__dirname, '../assets-raw/mascot/icon-source.png');
const OUTPUT_DIR = resolve(__dirname, '../public/icons');

/**
 * Samples the average RGB color from the top-left and top-right corners so
 * maskable/padded icons blend seamlessly with the portrait background.
 */
async function sampleBackgroundColor(inputPath) {
  const { data, info } = await sharp(inputPath)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const ch = info.channels;
  const sampleAt = (x, y) => {
    const idx = (y * info.width + x) * ch;
    return [data[idx] ?? 240, data[idx + 1] ?? 222, data[idx + 2] ?? 200];
  };
  const points = [
    sampleAt(4, 4),
    sampleAt(info.width - 5, 4),
    sampleAt(4, Math.floor(info.height * 0.25)),
    sampleAt(info.width - 5, Math.floor(info.height * 0.25)),
  ];
  const r = Math.round(points.reduce((acc, p) => acc + p[0], 0) / points.length);
  const g = Math.round(points.reduce((acc, p) => acc + p[1], 0) / points.length);
  const b = Math.round(points.reduce((acc, p) => acc + p[2], 0) / points.length);
  return { r, g, b, alpha: 1 };
}

function buildRoundedMaskSvg(size, radiusRatio = 0.225) {
  const rx = Math.round(size * radiusRatio);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <rect width="${size}" height="${size}" rx="${rx}" ry="${rx}" fill="#fff"/>
    </svg>`
  );
}

async function generateAnyIcon(size, bg) {
  const base = await sharp(SOURCE_ICON)
    .flatten({ background: bg })
    .resize(size, size, { fit: 'cover', position: 'centre' })
    .ensureAlpha()
    .toBuffer();

  return sharp(base)
    .composite([{ input: buildRoundedMaskSvg(size), blend: 'dest-in' }])
    .png({ compressionLevel: 9, palette: true, quality: 90, effort: 10 })
    .toBuffer();
}

async function generateAppleTouchIcon(size, bg) {
  // iOS Safari fills transparent pixels with black; keep fully opaque RGB/RGBA PNG.
  return sharp(SOURCE_ICON)
    .flatten({ background: bg })
    .resize(size, size, { fit: 'cover', position: 'centre' })
    .removeAlpha()
    .png({ compressionLevel: 9, palette: true, quality: 90, effort: 10 })
    .toBuffer();
}

async function generateMaskableIcon(size, bg) {
  // Scale portrait inward (~80%) so ears stay comfortably inside the maskable safe zone,
  // then overlay subtle linear edge fades matching the cream backdrop so there is
  // zero visible rectangular seam and zero black transparency artifact.
  const innerSize = Math.round(size * 0.8);
  const left = Math.round((size - innerSize) / 2);
  const top = Math.round((size - innerSize) * 0.56);
  const bgRgb = `rgb(${bg.r},${bg.g},${bg.b})`;

  const inner = await sharp(SOURCE_ICON)
    .flatten({ background: bg })
    .resize(innerSize, innerSize, { fit: 'cover', position: 'centre' })
    .toBuffer();

  const fadeSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${innerSize}" height="${innerSize}" viewBox="0 0 ${innerSize} ${innerSize}">
      <defs>
        <linearGradient id="t" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${bgRgb}" stop-opacity="1" />
          <stop offset="10%" stop-color="${bgRgb}" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="b" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="${bgRgb}" stop-opacity="1" />
          <stop offset="10%" stop-color="${bgRgb}" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="l" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="${bgRgb}" stop-opacity="1" />
          <stop offset="12%" stop-color="${bgRgb}" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="r" x1="1" y1="0" x2="0" y2="0">
          <stop offset="0%" stop-color="${bgRgb}" stop-opacity="1" />
          <stop offset="12%" stop-color="${bgRgb}" stop-opacity="0" />
        </linearGradient>
      </defs>
      <rect width="${innerSize}" height="${innerSize}" fill="url(#t)" />
      <rect width="${innerSize}" height="${innerSize}" fill="url(#b)" />
      <rect width="${innerSize}" height="${innerSize}" fill="url(#l)" />
      <rect width="${innerSize}" height="${innerSize}" fill="url(#r)" />
    </svg>`
  );

  const innerBlended = await sharp(inner)
    .composite([{ input: fadeSvg, blend: 'over' }])
    .toBuffer();

  return sharp({
    create: { width: size, height: size, channels: 3, background: bg },
  })
    .composite([{ input: innerBlended, top, left }])
    .png({ compressionLevel: 9, palette: true, quality: 90, effort: 10 })
    .toBuffer();
}

mkdirSync(OUTPUT_DIR, { recursive: true });
const bg = await sampleBackgroundColor(SOURCE_ICON);
console.log(`Sampled icon backdrop color: rgb(${bg.r}, ${bg.g}, ${bg.b})`);

const SPECS = [
  { file: 'icon-192.png', size: 192, render: () => generateAnyIcon(192, bg) },
  { file: 'icon-512.png', size: 512, render: () => generateAnyIcon(512, bg) },
  { file: 'icon-512-maskable.png', size: 512, render: () => generateMaskableIcon(512, bg) },
  { file: 'apple-touch-icon.png', size: 180, render: () => generateAppleTouchIcon(180, bg) },
];

for (const spec of SPECS) {
  const pngBuffer = await spec.render();
  const targetPath = resolve(OUTPUT_DIR, spec.file);
  writeFileSync(targetPath, pngBuffer);
  console.log(`Generated ${spec.file} (${spec.size}x${spec.size}, ${pngBuffer.byteLength} bytes)`);
}
