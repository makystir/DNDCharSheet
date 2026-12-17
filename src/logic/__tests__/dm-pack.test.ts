import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ABILITY_NAMES,
  ENTITY_KINDS,
  PACK_FORMAT,
  PACK_LIMITS,
  MEMBERSHIP_ROLES,
  PLACE_KINDS,
  TABLE_MODES,
  extractIdLinks,
  extractPackText,
  packEntityCount,
  parsePackJson,
  readPack,
  validatePack,
  type PackFile,
  type PackIssue,
} from '../dm-pack';
import { QUEST_STATUSES } from '../dm-journal';

const root = process.cwd();
const read = (...p: string[]): string => readFileSync(join(root, ...p), 'utf8');
const fixture = (name: string): string => read('src', 'logic', '__tests__', 'fixtures', 'dm-pack', name);
const sample = (): string => read('src', 'data', 'sample-campaign-pack.json');

function validated(raw: unknown): { pack: PackFile; issues: PackIssue[] } {
  const r = validatePack(raw);
  if (!r.ok) throw new Error(r.error);
  return { pack: r.pack, issues: r.issues };
}
function issuesOf(raw: unknown): PackIssue[] {
  const r = validatePack(raw);
  return r.ok ? r.issues : [];
}
const base = { format: PACK_FORMAT, version: 1 };
const errors = (raw: unknown) => issuesOf(raw).filter((i) => i.severity === 'error');
const warnings = (raw: unknown) => issuesOf(raw).filter((i) => i.severity === 'warning');

describe('golden packs', () => {
  it('validates the sample pack with no errors and no warnings', () => {
    const r = readPack(sample());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.issues).toEqual([]);
    for (const k of ENTITY_KINDS) expect(r.pack[k].length, k).toBeGreaterThan(0);
    const npcs = r.pack.npcs;
    expect(npcs.some((n) => n.role === 'Innkeeper' && n.statBlock === undefined && n.statBlockRef === undefined)).toBe(true);
    expect(npcs.some((n) => n.statBlockRef?.name === 'Guard')).toBe(true);
    expect(packEntityCount(r.pack)).toBe(ENTITY_KINDS.reduce((n, k) => n + r.pack[k].length, 0));
  });

  it('validates the minimal fixture', () => {
    const r = readPack(fixture('valid-minimal.json'));
    expect(r).toMatchObject({ ok: true, issues: [] });
  });

  it('names only creatures that exist in the Monster Manual library', () => {
    const names = new Set((JSON.parse(read('src', 'data', 'monsters.json')) as { name: string }[]).map((m) => m.name));
    const pack = JSON.parse(sample()) as PackFile;
    const used = pack.encounters.flatMap((e) => e.combatants.flatMap((c) => (c.ref?.name ? [c.ref.name] : [])));
    used.push(...pack.npcs.flatMap((n) => (n.statBlockRef?.name ? [n.statBlockRef.name] : [])));
    expect(used.length).toBeGreaterThan(0);
    for (const n of used) expect(names.has(n), n).toBe(true);
  });
});

describe('extractPackText and parsePackJson', () => {
  const pack = '{"format":"dnd-campaign-pack","version":1,"title":"T"}';
  it('accepts a bare object, a BOM, a fenced block and prose around the object', () => {
    expect(extractPackText(pack)).toEqual({ ok: true, text: pack });
    expect(extractPackText(`\uFEFF  ${pack}\n`)).toEqual({ ok: true, text: pack });
    expect(extractPackText(`Here you go:\n\`\`\`json\n${pack}\n\`\`\`\nEnjoy!`)).toEqual({ ok: true, text: pack });
    expect(extractPackText(`Sure! ${pack} Let me know if you want more.`)).toEqual({ ok: true, text: pack });
  });
  it('is string-aware when matching braces', () => {
    const tricky = '{"format":"dnd-campaign-pack","version":1,"title":"a } b { \\" }"}';
    expect(extractPackText(`x ${tricky} y`)).toEqual({ ok: true, text: tricky });
  });
  it('reports empty input and input with no object', () => {
    expect(extractPackText('   ').ok).toBe(false);
    expect(extractPackText('no json here').ok).toBe(false);
  });
  it('rejects over-size input before parsing', () => {
    const big = ' '.repeat(PACK_LIMITS.maxChars + 1);
    const e = extractPackText(big);
    expect(e.ok).toBe(false);
    const p = parsePackJson(big);
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.error).toMatch(/limit/);
  });
  it('gives a line and column for invalid JSON', () => {
    const r = parsePackJson(fixture('invalid-syntax.json'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/line 5, column \d+/);
    const r2 = readPack('{\n"a": 1\n"b": 2\n}');
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error).toMatch(/line 3/);
  });
  it('keeps going with an unterminated object so the parser can name the line', () => {
    const r = readPack('{\n"format": "dnd-campaign-pack",\n"version": 1,');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/Invalid JSON/);
  });
});

describe('validatePack: documents that are not packs', () => {
  it.each([null, 5, 'x', [], {}, { format: 'other', version: 1 }])('rejects %j', (raw) => {
    expect(validatePack(raw).ok).toBe(false);
  });
  it('rejects a bad or unsupported version', () => {
    expect(validatePack({ format: PACK_FORMAT }).ok).toBe(false);
    expect(validatePack({ format: PACK_FORMAT, version: 1.5 }).ok).toBe(false);
    const r = readPack(fixture('invalid-version.json'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/version 2/);
    expect(readPack(fixture('invalid-not-a-pack.json')).ok).toBe(false);
  });
});

describe('validatePack: entities', () => {
  it('drops invalid entities with a path and keeps the rest', () => {
    const r = readPack(fixture('invalid-entities.json'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pack.places.map((p) => p.id)).toEqual(['p0']);
    expect(r.pack.npcs.map((n) => n.id)).toEqual(['n0', 'n1', 'n2']);
    expect(r.pack.tables).toEqual([]);
    const errs = r.issues.filter((i) => i.severity === 'error');
    expect(errs.map((e) => e.path)).toEqual(expect.arrayContaining(['places[1].id', 'places[1]', 'npcs[3].name', 'npcs[3]', 'tables[0]']));
    expect(errs.find((e) => e.path === 'tables[0]')?.message).toMatch(/No row covers/);
  });

  it('fills defaults and canonicalises enumerations', () => {
    const { pack } = validated({
      ...base,
      places: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', kind: 'VILLAGE' }, { id: 'c', name: 'C', kind: 'moon' }],
      quests: [{ id: 'q', name: 'Q' }],
    });
    expect(pack.places.map((p) => p.kind)).toEqual(['other', 'village', 'other']);
    expect(pack.quests[0]?.status).toBe('open');
    expect(pack.title).toBe('');
  });

  it('warns about unknown fields and ignores them', () => {
    const raw = { ...base, extra: 1, notes: [{ id: 'a', name: 'A', mood: 'grim' }] };
    expect(warnings(raw).map((w) => w.path)).toEqual(['extra', 'notes[0].mood']);
    const { pack } = validated(raw);
    expect(pack.notes[0]).toEqual({ id: 'a', name: 'A' });
    expect('extra' in pack).toBe(false);
  });

  it('accepts a $schema key silently', () => {
    expect(issuesOf({ ...base, $schema: './dm-pack.schema.json' })).toEqual([]);
  });

  it('drops the second of two entities with the same id, across entity types', () => {
    const raw = { ...base, places: [{ id: 'x', name: 'First' }], npcs: [{ id: 'x', name: 'Second' }, { id: 'y', name: 'Third' }] };
    const { pack, issues } = validated(raw);
    expect(pack.places.map((p) => p.name)).toEqual(['First']);
    expect(pack.npcs.map((n) => n.id)).toEqual(['y']);
    expect(issues.find((i) => i.path === 'npcs[0].id')).toMatchObject({ severity: 'error' });
  });

  it('warns about unresolved and mistyped references and keeps the value', () => {
    const raw = {
      ...base,
      places: [{ id: 'p', name: 'P', parentId: 'nowhere' }],
      npcs: [{ id: 'n', name: 'N', placeId: 'n' }],
      quests: [{ id: 'q', name: 'Q', giverNpcId: 'p', description: 'See [[id:ghost]] and [[id:n]] and [[Plain Title]].' }],
      encounters: [{ id: 'e', name: 'E', combatants: [{ monsterId: 'missing' }] }],
    };
    const { pack, issues } = validated(raw);
    expect(pack.places[0]?.parentId).toBe('nowhere');
    expect(pack.quests[0]?.giverNpcId).toBe('p');
    expect(issues.every((i) => i.severity === 'warning')).toBe(true);
    expect(issues.map((i) => i.path).sort()).toEqual(
      ['encounters[0].combatants[0].monsterId', 'npcs[0].placeId', 'places[0].parentId', 'quests[0].description', 'quests[0].giverNpcId'].sort(),
    );
  });

  it('does not report references of dropped entities', () => {
    const raw = { ...base, npcs: [{ id: 'n', placeId: 'nowhere' }] };
    expect(warnings(raw)).toEqual([]);
    expect(errors(raw).map((e) => e.path)).toEqual(['npcs[0].name', 'npcs[0]']);
  });

  it('truncates oversize text with a warning', () => {
    const { pack, issues } = validated({ ...base, notes: [{ id: 'a', name: 'n'.repeat(150), description: 'd'.repeat(PACK_LIMITS.bodyMax + 5) }] });
    expect(pack.notes[0]?.name).toHaveLength(PACK_LIMITS.titleMax);
    expect(pack.notes[0]?.description).toHaveLength(PACK_LIMITS.bodyMax);
    expect(issues.filter((i) => i.severity === 'warning').map((i) => i.path)).toEqual(['notes[0].name', 'notes[0].description']);
  });

  it('drops entities past the entity cap with errors', () => {
    const notes = Array.from({ length: PACK_LIMITS.maxEntities + 3 }, (_, i) => ({ id: `n${i}`, name: `Note ${i}` }));
    const { pack, issues } = validated({ ...base, notes });
    expect(pack.notes).toHaveLength(PACK_LIMITS.maxEntities);
    expect(issues.filter((i) => i.severity === 'error').map((i) => i.path)).toEqual([
      `notes[${PACK_LIMITS.maxEntities}]`,
      `notes[${PACK_LIMITS.maxEntities + 1}]`,
      `notes[${PACK_LIMITS.maxEntities + 2}]`,
    ]);
  });

  it('reports a list that is not a list', () => {
    expect(errors({ ...base, npcs: 'many' }).map((e) => e.path)).toEqual(['npcs']);
    expect(errors({ ...base, npcs: [5] }).map((e) => e.path)).toEqual(['npcs[0]']);
  });
});

describe('validatePack: stat blocks, combatants and tables', () => {
  it('clamps numbers and reports it', () => {
    const { pack, issues } = validated({
      ...base,
      monsters: [{ id: 'm', name: 'M', ac: 99, hpMax: 0, abilities: { str: 40, dex: 0 }, proficiencyBonus: 12, initiativeMod: -50, legendaryUses: 11, cr: 5 }],
    });
    const m = pack.monsters[0];
    expect(m).toMatchObject({ ac: 40, hpMax: 1, abilities: { str: 30, dex: 1 }, proficiencyBonus: 9, initiativeMod: -10, legendaryUses: 10, cr: '5' });
    expect(issues.filter((i) => i.severity === 'warning')).toHaveLength(7);
  });

  it('needs name, ac and hpMax on a monster, and ac and hpMax on an inline stat block', () => {
    expect(errors({ ...base, monsters: [{ id: 'm', name: 'M', ac: 10 }] }).map((e) => e.path)).toEqual(['monsters[0].hpMax', 'monsters[0]']);
    const raw = { ...base, npcs: [{ id: 'n', name: 'N', statBlock: { hpMax: 5 } }] };
    const { pack } = validated(raw);
    expect(pack.npcs[0]).toEqual({ id: 'n', name: 'N' });
    expect(errors(raw).map((e) => e.path)).toEqual(['npcs[0].statBlock.ac']);
  });

  it('keeps statBlock when an NPC has both a statBlock and a reference', () => {
    const { pack, issues } = validated({
      ...base,
      npcs: [{ id: 'n', name: 'N', statBlockRef: { name: 'Guard' }, statBlock: { ac: 10, hpMax: 5 } }],
    });
    expect(pack.npcs[0]?.statBlock).toEqual({ ac: 10, hpMax: 5 });
    expect(pack.npcs[0]?.statBlockRef).toBeUndefined();
    expect(issues).toHaveLength(1);
  });

  it('keeps entries, saves and drops bad entries', () => {
    const { pack } = validated({
      ...base,
      monsters: [
        {
          id: 'm',
          name: 'M',
          ac: 10,
          hpMax: 5,
          saveProficiencies: ['str', 'STR', 'luck'],
          actions: [{ name: 'Bite', description: 'Bites.' }, { description: 'no name' }, 'x'],
        },
      ],
    });
    expect(pack.monsters[0]?.saveProficiencies).toEqual(['str']);
    expect(pack.monsters[0]?.actions).toEqual([{ name: 'Bite', description: 'Bites.' }]);
  });

  it('needs exactly one stat block source per combatant and defaults count to 1', () => {
    const raw = {
      ...base,
      monsters: [{ id: 'm', name: 'M', ac: 10, hpMax: 5 }],
      encounters: [{ id: 'e', name: 'E', combatants: [{ count: 2 }, { ref: { name: 'Wolf' } }, { ref: {} }, { ref: { key: 'monster-manual:Wolf' }, monsterId: 'm', count: 59 }] }],
    };
    const { pack } = validated(raw);
    expect(pack.encounters[0]?.combatants).toEqual([{ ref: { name: 'Wolf' }, count: 1 }, { ref: { key: 'monster-manual:Wolf' }, count: 59 }]);
    expect(errors(raw).map((e) => e.path)).toEqual([
      'encounters[0].combatants[0]',
      'encounters[0].combatants[0]',
      'encounters[0].combatants[2].ref',
      'encounters[0].combatants[2]',
      'encounters[0].combatants[2]',
    ]);
  });

  it('drops an encounter with more than 60 creatures', () => {
    const raw = { ...base, encounters: [{ id: 'e', name: 'E', combatants: [{ ref: { name: 'Wolf' }, count: 40 }, { ref: { name: 'Wolf' }, count: 21 }] }] };
    const { pack } = validated(raw);
    expect(pack.encounters).toEqual([]);
    expect(errors(raw)[0]?.path).toBe('encounters[0]');
  });

  it('validates tables like the table editor and drops the fields that do not fit the mode', () => {
    const { pack } = validated({
      ...base,
      tables: [
        { id: 'l', name: 'L', mode: 'list', sides: 6, rows: [{ text: 'a', weight: 3, from: 1, to: 2 }] },
        { id: 'd', name: 'D', mode: 'die', sides: 2, rows: [{ text: 'a', from: 1, to: 1, weight: 9 }, { text: 'b', from: 2, to: 2 }] },
      ],
    });
    expect(pack.tables[0]).toEqual({ id: 'l', name: 'L', mode: 'list', rows: [{ text: 'a', weight: 3 }] });
    expect(pack.tables[1]).toEqual({ id: 'd', name: 'D', mode: 'die', sides: 2, rows: [{ text: 'a', from: 1, to: 1 }, { text: 'b', from: 2, to: 2 }] });
    expect(errors({ ...base, tables: [{ id: 't', name: 'T', mode: 'list', rows: [] }] })[0]?.path).toBe('tables[0]');
    expect(errors({ ...base, tables: [{ id: 't', name: 'T', mode: 'die', rows: [{ text: 'a' }] }] })[0]?.path).toBe('tables[0]');
  });
});

describe('validatePack: sanitising', () => {
  it('strips HTML tags and control characters, normalises line endings and keeps tabs', () => {
    const { pack } = validated({
      ...base,
      notes: [{ id: 'a', name: 'A <b>bold</b> [x]\nname', description: 'One<script>alert(1)</script>\r\nTwo <!-- hidden -->\u0000\u0007\tTab <i>it</i> HP < 5 and 6 > 2' }],
    });
    expect(pack.notes[0]?.name).toBe('A bold x name');
    expect(pack.notes[0]?.description).toBe('One\nTwo \tTab it HP < 5 and 6 > 2');
  });

  it('does not let nested tags re-form a tag after stripping', () => {
    const { pack } = validated({
      ...base,
      notes: [
        { id: 'a', name: 'A', description: '<scr<script>ipt>alert(1)</scr</script>ipt>' },
        { id: 'b', name: 'B', description: '<<b>script>x' },
        { id: 'c', name: 'C', description: '<scr\u0000ipt>y' },
      ],
    });
    for (const n of pack.notes) expect(n.description ?? '').not.toMatch(/<\/?[a-z]/i);
    expect(pack.notes[1]?.description).toBe('x');
  });

  it('keeps [[links]] in bodies and extracts id links', () => {
    expect(extractIdLinks('a [[id:x]] b [[ id:y ]] [[Title]] [[id: z ]]')).toEqual(['x', 'z']);
    expect(extractIdLinks('[[id:one]] [[id:two]]')).toEqual(['one', 'two']);
    const { pack } = validated({ ...base, notes: [{ id: 'a', name: 'A', description: 'See [[Other]]' }] });
    expect(pack.notes[0]?.description).toBe('See [[Other]]');
  });

  it('ignores prototype-pollution keys and leaves Object.prototype alone', () => {
    const r = readPack(fixture('prototype-keys.json'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(r.pack.notes[0], '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(r.pack.notes[0], 'constructor')).toBe(false);
    expect(Object.getPrototypeOf(r.pack)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(r.pack.notes[0])).toBe(Object.prototype);
    expect(r.pack.notes[0]).toEqual({ id: 'n1', name: 'Note', description: 'Text' });
    expect(r.issues.every((i) => i.severity === 'warning')).toBe(true);
    expect(r.issues.map((i) => i.path)).toEqual(expect.arrayContaining(['__proto__', 'constructor', 'notes[0].__proto__', 'notes[0].constructor']));
  });
});

describe('documentation stays in step with the format', () => {
  const formatDoc = read('DM-IMPORT-FORMAT.md');
  const promptDoc = read('CLAUDE-CAMPAIGN-PACK-PROMPT.md');
  const enumerations = [...PLACE_KINDS, ...MEMBERSHIP_ROLES, ...QUEST_STATUSES, ...TABLE_MODES, ...ABILITY_NAMES, ...ENTITY_KINDS];

  it.each([
    ['DM-IMPORT-FORMAT.md', formatDoc],
    ['CLAUDE-CAMPAIGN-PACK-PROMPT.md', promptDoc],
  ])('%s names every enumeration value and limit', (_name, doc) => {
    for (const v of enumerations) expect(doc.includes(`\`${v}\``) || doc.includes(`"${v}"`), `enumeration ${v}`).toBe(true);
    for (const [k, v] of Object.entries(PACK_LIMITS)) {
      const found = k === 'idMax' ? doc.includes('{0,63}') : doc.includes(String(v));
      expect(found, `limit ${k}=${v}`).toBe(true);
    }
    expect(doc).toContain(PACK_FORMAT);
  });

  it.each([
    ['DM-IMPORT-FORMAT.md', formatDoc, 4],
    ['CLAUDE-CAMPAIGN-PACK-PROMPT.md', promptDoc, 1],
  ])('every pack example in %s validates', (_name, doc, minimum) => {
    const blocks = [...doc.matchAll(/^```json\r?\n([\s\S]*?)^```/gm)].map((m) => m[1] ?? '');
    const packs = blocks.map((b) => JSON.parse(b) as { format?: string }).filter((b) => b.format === PACK_FORMAT);
    expect(packs.length).toBeGreaterThanOrEqual(minimum);
    for (const p of packs) {
      const r = validatePack(p);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.issues).toEqual([]);
    }
  });
});
