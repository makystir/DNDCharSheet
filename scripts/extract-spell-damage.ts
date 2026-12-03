/**
 * Generator for src/data/spell-damage.ts (spell damage dice, types, upcast and
 * cantrip tiers read from the PHB 2024 spell text in src/data/spells.ts).
 *
 * Run with: `npm run gen:spell-damage`.
 * Drift check: `npm run gen:spell-damage:check` regenerates to a buffer and
 * fails if it differs from the committed file.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { SPELL_CATALOG } from '../src/data/spells.ts';
import { extractSpellDamage, renderSpellDamageModule } from './spell-damage-extract.ts';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_PATH = join(REPO_ROOT, 'src', 'data', 'spell-damage.ts');

const result = extractSpellDamage(SPELL_CATALOG);
const text = renderSpellDamageModule(result);

if (process.argv.includes('--check')) {
  const current = readFileSync(OUTPUT_PATH, 'utf8').replace(/\r\n/g, '\n');
  if (current !== text) {
    console.error('src/data/spell-damage.ts is out of date. Run `npm run gen:spell-damage`.');
    process.exit(1);
  }
  console.log('src/data/spell-damage.ts is up to date.');
} else {
  writeFileSync(OUTPUT_PATH, text, 'utf8');
  console.log(
    `Wrote ${Object.keys(result.damage).length} spells and ${result.unparsed.length} unparsed to ${OUTPUT_PATH}`,
  );
}
