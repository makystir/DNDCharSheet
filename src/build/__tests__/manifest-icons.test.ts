// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '..', '..', '..');
const manifest = JSON.parse(readFileSync(resolve(root, 'public/manifest.json'), 'utf8')) as {
  icons: { src: string; sizes: string; type: string; purpose?: string }[];
};

/** Width and height from a PNG IHDR chunk. */
function pngSize(file: string): [number, number] {
  const buf = readFileSync(file);
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

describe('PWA manifest icons', () => {
  it('lists 192, 512 and a maskable PNG icon whose files exist at the stated size', () => {
    const png = manifest.icons.filter((i) => i.type === 'image/png');
    const sizes = png.map((i) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(png.some((i) => i.purpose === 'maskable')).toBe(true);
    for (const icon of png) {
      const file = resolve(root, 'public', icon.src.replace('/DNDCharSheet/', ''));
      expect(existsSync(file), icon.src).toBe(true);
      const [w, h] = pngSize(file);
      expect(`${w}x${h}`).toBe(icon.sizes);
    }
  });
});
