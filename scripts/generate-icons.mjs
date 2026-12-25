import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = resolve(__dirname, '../public/icons');

/**
 * Generates the FoxyEng fox logo SVG.
 * - rounded: adds rounded corners (false for apple-touch-icon & maskable)
 * - safeScale: scales the emblem inward to respect maskable icon safe zones (80% circle)
 */
function buildFoxSvg(size, { rounded = false, safeScale = 1 } = {}) {
  const rx = rounded ? Math.round(size * 0.225) : 0;
  const center = size / 2;
  const innerTransform =
    safeScale === 1
      ? ''
      : `transform="translate(${center} ${center}) scale(${safeScale}) translate(${-center} ${-center})"`;

  const s = (n) => ((n / 512) * size).toFixed(2);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f97316" />
      <stop offset="100%" stop-color="#c2410c" />
    </linearGradient>
    <linearGradient id="ear" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fff7ed" />
      <stop offset="100%" stop-color="#ffedd5" />
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${rx}" ry="${rx}" fill="url(#bg)" />
  <g ${innerTransform}>
    <!-- Ears -->
    <path d="M${s(128)} ${s(134)} L${s(208)} ${s(236)} L${s(118)} ${s(292)} Z" fill="url(#ear)" />
    <path d="M${s(384)} ${s(134)} L${s(304)} ${s(236)} L${s(394)} ${s(292)} Z" fill="url(#ear)" />
    <!-- Inner ear accents -->
    <path d="M${s(146)} ${s(168)} L${s(188)} ${s(226)} L${s(140)} ${s(258)} Z" fill="#fdba74" />
    <path d="M${s(366)} ${s(168)} L${s(324)} ${s(226)} L${s(372)} ${s(258)} Z" fill="#fdba74" />
    <!-- Face -->
    <path d="M${s(256)} ${s(398)} C${s(164)} ${s(398)} ${s(118)} ${s(312)} ${s(142)} ${s(218)} C${s(178)} ${s(242)} ${s(216)} ${s(252)} ${s(256)} ${s(252)} C${s(296)} ${s(252)} ${s(334)} ${s(242)} ${s(370)} ${s(218)} C${s(394)} ${s(312)} ${s(348)} ${s(398)} ${s(256)} ${s(398)} Z" fill="#ffffff" />
    <!-- Cheeks / muzzle -->
    <path d="M${s(256)} ${s(398)} C${s(210)} ${s(398)} ${s(184)} ${s(364)} ${s(188)} ${s(326)} L${s(256)} ${s(352)} L${s(324)} ${s(326)} C${s(328)} ${s(364)} ${s(302)} ${s(398)} ${s(256)} ${s(398)} Z" fill="#ffedd5" />
    <!-- Eyes -->
    <circle cx="${s(208)}" cy="${s(294)}" r="${s(16)}" fill="#0f172a" />
    <circle cx="${s(304)}" cy="${s(294)}" r="${s(16)}" fill="#0f172a" />
    <circle cx="${s(203)}" cy="${s(288)}" r="${s(5)}" fill="#ffffff" />
    <circle cx="${s(299)}" cy="${s(288)}" r="${s(5)}" fill="#ffffff" />
    <!-- Nose -->
    <path d="M${s(236)} ${s(332)} Q${s(256)} ${s(324)} ${s(276)} ${s(332)} L${s(256)} ${s(356)} Z" fill="#0f172a" />
  </g>
</svg>`;
}

const ICONS = [
  { file: 'icon-192.png', size: 192, rounded: true, safeScale: 1 },
  { file: 'icon-512.png', size: 512, rounded: true, safeScale: 1 },
  { file: 'icon-512-maskable.png', size: 512, rounded: false, safeScale: 0.72 },
  { file: 'apple-touch-icon.png', size: 180, rounded: false, safeScale: 0.88 },
];

mkdirSync(OUTPUT_DIR, { recursive: true });

for (const spec of ICONS) {
  const svg = buildFoxSvg(spec.size, { rounded: spec.rounded, safeScale: spec.safeScale });
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: spec.size },
  });
  const pngBuffer = resvg.render().asPng();
  const targetPath = resolve(OUTPUT_DIR, spec.file);
  writeFileSync(targetPath, pngBuffer);
  console.log(`Generated ${spec.file} (${spec.size}x${spec.size}, ${pngBuffer.byteLength} bytes)`);
}
