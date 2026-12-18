import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Guards against a script re-saving a source file with the wrong encoding, which turned the
// swords glyph in the DM title into mojibake.
describe('DM shell source encoding', () => {
  it('keeps the swords glyph in the DM app title', () => {
    const src = readFileSync(join(process.cwd(), 'src', 'components', 'dm', 'DmShell.tsx'), 'utf8');
    expect(src).toContain('\u2694 D&amp;D 5.5e');
    expect(src).not.toContain('\u00e2\u0161');
  });
});
