import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { INVOCATION_LIST } from '../../data/invocations';
import { METAMAGIC_LIST } from '../../data/metamagic';
import { MANEUVER_LIST } from '../../data/maneuvers';
import { CREATURE_LIST } from '../../data/creatures';
import { DIVINE_ORDER_OPTIONS, PRIMAL_ORDER_OPTIONS, BLESSED_STRIKES_OPTIONS, ELEMENTAL_FURY_OPTIONS, SUBCLASS_PICK_OPTIONS, ARTISANS_TOOLS, MUSICAL_INSTRUMENTS } from '../../data/class-options';
import { FEAT_CATALOG } from '../../data/feats';
import { resolveCreatureTooltip } from '../tooltip-content';
/**
 * G-09 (assistant nudge audit): player-facing citations name printed PHB pages ("p. 70"), never lines of the
 * local Markdown copy ("L3228"). Line numbers stay in code comments only. This scans every string, template
 * and JSX text literal in the app source (comments are not literals) for an `L` followed by 3+ digits.
 */
const SRC = join(process.cwd(), 'src');
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__' && entry.name !== 'node_modules') sourceFiles(path, out);
    } else if (/\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)) out.push(path);
  }
  return out;
}
function literalsWithLineNumbers(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  if (!/L\d{3,}/.test(text)) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    const literal =
      ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) || ts.isTemplateTail(node) || ts.isJsxText(node);
    if (literal && /L\d{3,}/.test(node.getText(sf))) {
      found.push(`${file.slice(SRC.length + 1)}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}
describe('player-facing citations', () => {
  it('never show local Markdown line numbers (L1234)', () => {
    const offenders = sourceFiles(SRC).flatMap(literalsWithLineNumbers);
    expect(offenders).toEqual([]);
  });
  it('never show line numbers in citations built at run time from the data catalogs', () => {
    const catalogs = [
      INVOCATION_LIST, METAMAGIC_LIST, MANEUVER_LIST, CREATURE_LIST, FEAT_CATALOG,
      DIVINE_ORDER_OPTIONS, PRIMAL_ORDER_OPTIONS, BLESSED_STRIKES_OPTIONS, ELEMENTAL_FURY_OPTIONS,
      SUBCLASS_PICK_OPTIONS, ARTISANS_TOOLS, MUSICAL_INSTRUMENTS,
    ];
    const offenders: string[] = [];
    const walk = (value: unknown, path: string): void => {
      if (typeof value === 'string') {
        if (/(^|[^A-Za-z0-9])L\d{3,}/.test(value)) offenders.push(`${path}: ${value}`);
      } else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}[${i}]`));
      else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`);
    };
    catalogs.forEach((catalog, i) => walk(catalog, `catalog${i}`));
    for (const creature of CREATURE_LIST) {
      for (const section of resolveCreatureTooltip(creature.id)?.sections ?? []) walk(section.text, `${creature.id}.${section.label}`);
    }
    expect(offenders).toEqual([]);
  });
});