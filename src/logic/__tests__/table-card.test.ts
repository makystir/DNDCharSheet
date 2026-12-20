import { describe, it, expect } from 'vitest';
import type { Character } from '../../types/character';
import { BLANK_CHARACTER, CURRENT_VERSION } from '../../types/character';
import {
  TABLE_CARD_FIELDS,
  buildTableCard,
  parseTableCardPayload,
  sanitizeTableCard,
  tableCardText,
} from '../table-card';
import { buildShareLink } from '../share-link';
import { decodeSharePayload, encodeSharePayload } from '../share-codec';
import { parseViewRoute } from '../view-route';
import { validateSharedPayload } from '../share-validate';
import { passivePerceptionBreakdown } from '../passive-checks';

function fixture(overrides: Partial<Character> = {}): Character {
  return {
    ...structuredClone(BLANK_CHARACTER),
    _v: CURRENT_VERSION,
    id: 'tc',
    name: 'Mira',
    level: 5,
    abilities: { str: 8, dex: 14, con: 14, int: 16, wis: 12, cha: 10 },
    classes: [{ id: 'wizard', level: 5 }],
    ...overrides,
  };
}

describe('buildTableCard', () => {
  it('lists the configured fields in order, with a per-class spell DC and attack', () => {
    const card = buildTableCard(fixture());
    const ids = card.fields.map((f) => f.id);
    expect(ids).toEqual([
      'ac',
      'hp',
      'speed',
      'passivePerception',
      'passiveInsight',
      'passiveInvestigation',
      'spellSaveDc:wizard',
      'spellAttack:wizard',
      'languages',
      'darkvision',
      'proficiency',
      'size',
    ]);
    expect(TABLE_CARD_FIELDS.map((f) => f.id)).toContain('passiveInsight');
  });

  it('uses the existing breakdowns for its numbers', () => {
    const c = fixture();
    const card = buildTableCard(c);
    const get = (id: string) => card.fields.find((f) => f.id === id)!;
    expect(get('passivePerception').value).toBe(String(passivePerceptionBreakdown(c).total));
    // INT 16 = +3, proficiency +3 at level 5: DC 8 + 3 + 3 = 14, attack +6 (PHB 2024 Spellcasting).
    expect(get('spellSaveDc:wizard').value).toBe('14');
    expect(get('spellAttack:wizard').value).toBe('+6');
    expect(get('proficiency').value).toBe('+3');
    expect(get('ac').breakdown).toBeDefined();
    expect(get('passiveInsight').breakdown!.components[0]).toEqual({ label: 'Base', value: 10 });
  });

  it('has no spell fields for a non-caster', () => {
    const card = buildTableCard(fixture({ classes: [{ id: 'fighter', level: 5 }] }));
    expect(card.fields.some((f) => f.id.startsWith('spell'))).toBe(false);
  });
});

describe('tableCardText', () => {
  it('is the name, the subtitle and one Label: value line per field', () => {
    const card = buildTableCard(fixture());
    const lines = tableCardText(card).split('\n');
    expect(lines[0]).toBe('Mira');
    expect(lines[1]).toBe(card.subtitle);
    expect(lines).toHaveLength(2 + card.fields.length);
    expect(lines).toContain('Spell save DC (Wizard): 14');
    expect(lines).toContain('Proficiency bonus: +3');
  });
});

describe('old short card link (no longer made, still opens)', () => {
  const where = { origin: 'https://x.test', pathname: '/app/' };
  const now = () => new Date('2026-03-04T05:06:07.000Z');

  it('encodes only the table card (not the whole character) and decodes back to the card', async () => {
    const c = fixture();
    // The payload an old short card link carried: the card and a date.
    const encoded = await encodeSharePayload(JSON.stringify({ tableCard: buildTableCard(c), sharedAt: now().toISOString() }));
    const decoded = await decodeSharePayload(encoded);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    // The payload carries the card and a date only — no character export fields.
    const payload = JSON.parse(decoded.json) as Record<string, unknown>;
    expect(Object.keys(payload).sort()).toEqual(['sharedAt', 'tableCard']);
    const parsed = parseTableCardPayload(decoded.json);
    expect(parsed?.card).toEqual(buildTableCard(c));
    expect(parsed?.sharedAt).toBe('2026-03-04T05:06:07.000Z');
  });

  it('leaves an ordinary link (and an old link without the flag) unchanged', async () => {
    const full = await buildShareLink(fixture(), where, now);
    const encoded = parseViewRoute(full.href.slice(full.href.indexOf('#')))!;
    const decoded = await decodeSharePayload(encoded);
    if (!decoded.ok) throw new Error('decode failed');
    expect(parseTableCardPayload(decoded.json)).toBeUndefined();
    const valid = validateSharedPayload(decoded.json);
    expect(valid.ok).toBe(true);
    // An old payload: a plain character export with no sharedAt and no card flag.
    const old = JSON.stringify({ ...structuredClone(BLANK_CHARACTER), id: 'old', name: 'Old' });
    expect(parseTableCardPayload(old)).toBeUndefined();
    expect(validateSharedPayload(old).ok).toBe(true);
  });
});

describe('sanitizeTableCard (untrusted input)', () => {
  it('rejects non-cards and drops malformed fields', () => {
    expect(sanitizeTableCard(null)).toBeUndefined();
    expect(sanitizeTableCard({ name: 1, subtitle: 's', fields: [] })).toBeUndefined();
    const card = sanitizeTableCard({
      name: 'A',
      subtitle: 'B',
      fields: [
        { id: 'ac', label: 'AC', value: '15', breakdown: { total: 15, components: [{ label: 'Base', value: 15 }, { label: 'x', value: 'bad' }] } },
        { id: 'bad', label: 'Bad', value: 5 },
        'junk',
      ],
    });
    expect(card?.fields).toHaveLength(1);
    expect(card?.fields[0].breakdown?.components).toEqual([{ label: 'Base', value: 15 }]);
  });
});
