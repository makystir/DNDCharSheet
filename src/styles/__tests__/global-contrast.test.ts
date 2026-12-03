import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../global.css'), 'utf8');

/** Parse `--name: #rrggbb;` declarations out of a CSS block. */
function tokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2].toLowerCase();
  return out;
}

/** Return the body of the first `selector { ... }` that starts at `from`. */
function blockAfter(source: string, selector: string, from = 0): string {
  const start = source.indexOf(selector, from);
  if (start < 0) throw new Error(`selector not found: ${selector}`);
  const open = source.indexOf('{', start);
  const close = source.indexOf('}', open);
  return source.slice(open + 1, close);
}

function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = ch.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio. */
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const mediaStart = css.indexOf('@media (prefers-contrast: more)');
const darkBase = tokens(blockAfter(css, ':root {'));
const lightBase = { ...darkBase, ...tokens(blockAfter(css, ":root[data-theme='light']")) };
const darkMore = { ...darkBase, ...tokens(blockAfter(css, ':root {', mediaStart)) };
const lightMore = { ...lightBase, ...tokens(blockAfter(css, ":root[data-theme='light']", mediaStart)) };

describe('global.css text size and prefers-contrast', () => {
  it('defines the text-size root classes', () => {
    expect(css).toMatch(/:root\.text-size-large\s*\{\s*font-size:\s*112\.5%/);
    expect(css).toMatch(/:root\.text-size-larger\s*\{\s*font-size:\s*125%/);
  });

  it('has a prefers-contrast: more block', () => {
    expect(mediaStart).toBeGreaterThan(0);
  });

  for (const [name, more, base] of [
    ['dark', darkMore, darkBase],
    ['light', lightMore, lightBase],
  ] as const) {
    describe(`${name} theme`, () => {
      const surfaces = ['--bg-primary', '--bg-secondary', '--bg-tertiary'];

      it('text and accents reach 7:1 on every surface', () => {
        for (const token of ['--text-primary', '--text-secondary', '--accent-gold', '--accent-blue', '--danger']) {
          for (const s of surfaces) {
            expect(contrast(more[token], more[s]), `${token} on ${s}`).toBeGreaterThanOrEqual(7);
          }
        }
      });

      it('borders reach 3:1 against the card surface and are stronger than before', () => {
        for (const token of ['--border', '--border-strong']) {
          expect(contrast(more[token], more['--bg-secondary']), token).toBeGreaterThanOrEqual(3);
          expect(contrast(more[token], more['--bg-secondary']), token).toBeGreaterThan(
            contrast(base[token], base['--bg-secondary']),
          );
        }
      });
    });
  }
});
