import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const EXPECTED_ICONS = [
  { file: 'icon-192.png', width: 192, height: 192 },
  { file: 'icon-512.png', width: 512, height: 512 },
  { file: 'icon-512-maskable.png', width: 512, height: 512 },
  { file: 'apple-touch-icon.png', width: 180, height: 180 },
] as const;

describe('PWA raster PNG icons', () => {
  for (const icon of EXPECTED_ICONS) {
    it(`has valid PNG signature and exact ${icon.width}x${icon.height} IHDR dimensions for ${icon.file}`, () => {
      const filePath = resolve(process.cwd(), 'public/icons', icon.file);
      expect(existsSync(filePath), `Missing icon file: ${filePath}`).toBe(true);

      const buffer = readFileSync(filePath);
      expect(buffer.length).toBeGreaterThan(24);
      expect(buffer.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);

      const chunkType = buffer.subarray(12, 16).toString('ascii');
      expect(chunkType).toBe('IHDR');

      const width = buffer.readUInt32BE(16);
      const height = buffer.readUInt32BE(20);
      expect(width).toBe(icon.width);
      expect(height).toBe(icon.height);
    });
  }
});
