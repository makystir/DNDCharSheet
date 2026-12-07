import { describe, expect, it } from 'vitest';
import { createCharacter } from '../../storage/character-store';
import { importFromJSON } from '../../storage/export-import';
import type { Character, InventoryItem } from '../../types/character';
import { weaponAttackProfile } from '../attacks';
import { castSpellAsRitual, canCastAsRitual } from '../cast-spell';
import { classAlwaysPreparedSpells } from '../spellcasting';
import { grantedSpellSources } from '../granted-spells';
import { knownSpellsByClass } from '../known-spells';
import { creationOpenItems } from '../creation-open-items';
import { validateSharedPayload } from '../share-validate';
import {
  PACT_TOME_CANTRIPS,
  PACT_TOME_RITUALS,
  pactTomeCantripPool,
  pactTomePicks,
  pactTomeRitualPool,
  sanitizePactTome,
  setPactWeapon,
} from '../pact-tome';

/** A level 1 Warlock with the given invocations and Book of Shadows picks (PHB 2024 p.156). */
function warlock(invocations: string[], pactTome?: { cantrips: string[]; rituals: string[] }): Character {
  return {
    ...createCharacter('Hex'),
    level: 1,
    classes: [{ id: 'warlock', level: 1 }],
    classChoices: { 'warlock.invocations': invocations },
    spellcasting: {
      byClass: { warlock: { cantrips: ['eldritch-blast', 'mage-hand'], prepared: ['hex', 'armor-of-agathys'] } },
      ...(pactTome ? { pactTome } : {}),
    },
  } as unknown as Character;
}

const TOME = {
  cantrips: ['guidance', 'light', 'druidcraft'],
  rituals: ['detect-magic', 'alarm'],
};

describe('Pact of the Tome (PHB 2024 p.156)', () => {
  it('offers any class cantrip and any level 1 Ritual spell', () => {
    expect(pactTomeCantripPool().every((s) => s.level === 0)).toBe(true);
    expect(pactTomeCantripPool().length).toBeGreaterThan(30);
    const rituals = pactTomeRitualPool();
    expect(rituals.length).toBeGreaterThan(5);
    expect(rituals.every((s) => s.level === 1 && s.ritual)).toBe(true);
    expect(rituals.map((s) => s.id)).toContain('detect-magic');
    expect(rituals.map((s) => s.id)).not.toContain('bless');
  });

  it('shows the three cantrips and two rituals as Warlock spells', () => {
    const c = warlock(['pact-of-the-tome'], TOME);
    const w = knownSpellsByClass(c)[0];
    expect(w.classId).toBe('warlock');
    expect(w.cantrips).toEqual(expect.arrayContaining(['eldritch-blast', 'guidance', 'light', 'druidcraft']));
    expect(w.prepared).toEqual(expect.arrayContaining(['hex', 'detect-magic', 'alarm']));
    const src = grantedSpellSources(c).find((s) => s.origin === 'invocation')!;
    expect(src).toMatchObject({ asClass: 'warlock', originId: 'pact-of-the-tome', ability: 'cha' });
    expect(src.cantrips).toEqual(TOME.cantrips);
    expect(src.spells).toEqual(TOME.rituals);
  });

  it('ignores the picks without the invocation, and drops spells the Warlock already has', () => {
    expect(pactTomePicks(warlock([], TOME))).toEqual({ cantrips: [], rituals: [] });
    expect(grantedSpellSources(warlock([], TOME))).toEqual([]);
    const dup = warlock(['pact-of-the-tome'], { cantrips: ['eldritch-blast', 'guidance'], rituals: ['detect-magic'] });
    expect(pactTomePicks(dup)).toEqual({ cantrips: ['guidance'], rituals: ['detect-magic'] });
  });

  it('caps the picks at 3 cantrips and 2 rituals and rejects non-Ritual level 1 spells', () => {
    const c = warlock(['pact-of-the-tome'], {
      cantrips: ['guidance', 'light', 'druidcraft', 'mending'],
      rituals: ['detect-magic', 'bless', 'alarm', 'identify'],
    });
    const picks = pactTomePicks(c);
    expect(picks.cantrips).toHaveLength(PACT_TOME_CANTRIPS);
    expect(picks.rituals).toEqual(['detect-magic', 'alarm']);
    expect(picks.rituals).toHaveLength(PACT_TOME_RITUALS);
  });

  it('is a required open item until all five are chosen', () => {
    const none = creationOpenItems(warlock(['pact-of-the-tome']));
    const item = none.find((i) => i.id === 'pact-of-the-tome');
    expect(item).toMatchObject({ kind: 'required', editTarget: 'spells', have: 0, need: 5 });
    expect(item?.reason).toContain('3 cantrips');
    expect(item?.reason).toContain('2 level 1 Ritual spells');
    const part = creationOpenItems(warlock(['pact-of-the-tome'], { cantrips: TOME.cantrips, rituals: ['alarm'] }));
    expect(part.find((i) => i.id === 'pact-of-the-tome')?.reason).toBe('pick 1 level 1 Ritual spell for your Book of Shadows');
    expect(creationOpenItems(warlock(['pact-of-the-tome'], TOME)).some((i) => i.id === 'pact-of-the-tome')).toBe(false);
    expect(creationOpenItems(warlock(['pact-of-the-blade'])).some((i) => i.id === 'pact-of-the-tome')).toBe(false);
  });

  it('lets a Tome ritual be cast as a Ritual', () => {
    const c = warlock(['pact-of-the-tome'], TOME);
    expect(canCastAsRitual(c, 'detect-magic')).toBe(true);
    expect(castSpellAsRitual(c, 'alarm')).not.toBeNull();
    expect(canCastAsRitual(warlock(['pact-of-the-blade'], TOME), 'detect-magic')).toBe(false);
  });
});

describe('Pact of the Chain (PHB 2024 p.156)', () => {
  it('always prepares Find Familiar', () => {
    const entry = { id: 'warlock', level: 1 } as const;
    expect(classAlwaysPreparedSpells(entry, warlock(['pact-of-the-chain']))).toContain('find-familiar');
    expect(classAlwaysPreparedSpells(entry, warlock(['pact-of-the-blade']))).not.toContain('find-familiar');
    expect(knownSpellsByClass(warlock(['pact-of-the-chain']))[0].prepared).toContain('find-familiar');
  });
});

describe('saved data stays compatible', () => {
  it('an old Warlock save without pactTome loads unchanged', () => {
    const old = warlock(['pact-of-the-tome']);
    const json = JSON.stringify(old);
    expect(importFromJSON(json).character?.spellcasting).toEqual(old.spellcasting);
    const shared = validateSharedPayload(json);
    expect(shared.ok).toBe(true);
    if (shared.ok) expect(shared.character.spellcasting).toEqual(old.spellcasting);
  });

  it('keeps good picks and drops bad ones on import and share', () => {
    const c = warlock(['pact-of-the-tome'], { cantrips: ['guidance', 'bless', 'nonsense'], rituals: ['alarm', 'bless'] } as never);
    const json = JSON.stringify(c);
    const want = { cantrips: ['guidance'], rituals: ['alarm'] };
    expect(importFromJSON(json).character?.spellcasting?.pactTome).toEqual(want);
    const shared = validateSharedPayload(json);
    expect(shared.ok).toBe(true);
    if (shared.ok) expect(shared.character.spellcasting?.pactTome).toEqual(want);
  });

  it('sanitizePactTome removes an empty or malformed block and leaves other fields alone', () => {
    for (const bad of [null, 5, [], { cantrips: 'x' }, { cantrips: ['bless'], rituals: ['bless'] }]) {
      const sc: Record<string, unknown> = { pactSlotsExpended: 1, pactTome: bad };
      sanitizePactTome(sc);
      expect(sc).toEqual({ pactSlotsExpended: 1 });
    }
    const plain = { byClass: {} };
    sanitizePactTome(plain);
    expect(plain).toEqual({ byClass: {} });
  });
});

describe('Pact of the Blade (PHB 2024 p.156)', () => {
  const sword: InventoryItem = { id: 'sw', kind: 'weapon', catalogId: 'longsword', quantity: 1 };
  const bow: InventoryItem = { id: 'bw', kind: 'weapon', catalogId: 'shortbow', quantity: 1 };
  /** Str 8, Dex 14, Cha 16: Charisma is the best melee modifier, and a Warlock has no Martial proficiency. */
  const blade = (invocations: string[], bonded?: string): Character => {
    const c = warlock(invocations);
    return {
      ...c,
      abilities: { str: 8, dex: 14, con: 12, int: 10, wis: 10, cha: 16 },
      inventory: [sword, bow],
      equipped: { weaponItemIds: ['sw', 'bw'], ...(bonded ? { pactWeaponItemId: bonded } : {}) },
    } as Character;
  };

  it('attacks and damages with Charisma and is proficient with the bonded melee weapon', () => {
    const p = weaponAttackProfile(blade(['pact-of-the-blade'], 'sw'), sword)!;
    expect(p.attack.ability).toBe('cha');
    expect(p.proficiency).toMatchObject({ proficient: true, source: 'pact' });
    // Cha +3 and Proficiency +2.
    expect(p.attack.breakdown.total).toBe(5);
    expect(p.attack.breakdown.components.map((c) => c.label)).toContain('Charisma mod');
    expect(p.damage.flat).toBe(3);
    expect(p.damage.breakdown.note).toContain('Necrotic, Psychic or Radiant');
  });

  it('changes nothing without the bond, without the invocation or for a ranged weapon', () => {
    const plain = weaponAttackProfile(blade(['pact-of-the-blade']), sword)!;
    expect(plain.attack.ability).toBe('str');
    expect(plain.proficiency.proficient).toBe(false);
    expect(weaponAttackProfile(blade(['pact-of-the-chain'], 'sw'), sword)!.attack.ability).toBe('str');
    expect(weaponAttackProfile(blade(['pact-of-the-blade'], 'bw'), bow)!.attack.ability).toBe('dex');
  });

  it('bonds one weapon at a time and unbonds cleanly', () => {
    const c = blade(['pact-of-the-blade']);
    const one = setPactWeapon(c, 'sw');
    expect(one.equipped?.pactWeaponItemId).toBe('sw');
    expect(setPactWeapon(one, 'bw').equipped?.pactWeaponItemId).toBe('bw');
    const none = setPactWeapon(one, undefined);
    expect(none.equipped).toEqual({ weaponItemIds: ['sw', 'bw'] });
  });
});