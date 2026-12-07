import { describe, expect, it } from 'vitest';
import { getSpell, spellsForClass } from '../spells';
import {
  RECOMMENDED_SPELLS,
  RECOMMENDED_SUBCLASS_SPELLS,
  recommendedSpellsFor,
  type RecommendedSpells,
} from '../recommended-spells';

/**
 * PHB 2024 class descriptions (Spellcasting / Pact Magic / Spellbook), verified on the page images.
 * The names are the oracle; the ids in the table must resolve to those spells.
 */
const BOOK: Record<string, { cantrips: string[]; level1: string[] }> = {
  bard: { cantrips: ['Dancing Lights', 'Vicious Mockery'], level1: ['Charm Person', 'Color Spray', 'Dissonant Whispers', 'Healing Word'] },
  cleric: { cantrips: ['Guidance', 'Sacred Flame', 'Thaumaturgy'], level1: ['Bless', 'Cure Wounds', 'Guiding Bolt', 'Shield of Faith'] },
  druid: { cantrips: ['Druidcraft', 'Produce Flame'], level1: ['Animal Friendship', 'Cure Wounds', 'Faerie Fire', 'Thunderwave'] },
  paladin: { cantrips: [], level1: ['Heroism', 'Searing Smite'] },
  ranger: { cantrips: [], level1: ['Cure Wounds', 'Ensnaring Strike'] },
  sorcerer: { cantrips: ['Light', 'Prestidigitation', 'Shocking Grasp', 'Sorcerous Burst'], level1: ['Burning Hands', 'Detect Magic'] },
  warlock: { cantrips: ['Eldritch Blast', 'Prestidigitation'], level1: ['Charm Person', 'Hex'] },
  wizard: { cantrips: ['Light', 'Mage Hand', 'Ray of Frost'], level1: ['Detect Magic', 'Feather Fall', 'Mage Armor', 'Magic Missile', 'Sleep', 'Thunderwave'] },
};

const names = (ids: readonly string[]) => ids.map((id) => getSpell(id)?.name);

describe('RECOMMENDED_SPELLS (PHB 2024 class descriptions)', () => {
  it.each(Object.keys(BOOK))('%s matches the book', (classId) => {
    const row = RECOMMENDED_SPELLS[classId];
    expect(names(row.cantrips)).toEqual(BOOK[classId].cantrips);
    expect(names(row.level1)).toEqual(BOOK[classId].level1);
  });

  it('has an entry for every level 1 caster with a recommendation, and none for the rest', () => {
    expect(Object.keys(RECOMMENDED_SPELLS).sort()).toEqual(Object.keys(BOOK).sort());
    expect(recommendedSpellsFor('fighter')).toBeUndefined();
    expect(recommendedSpellsFor('barbarian')).toBeUndefined();
  });

  it('only recommends spells of the right level that the class can learn', () => {
    for (const [classId, row] of Object.entries(RECOMMENDED_SPELLS)) {
      const list = new Set(spellsForClass(classId).map((s) => s.id as string));
      for (const id of row.cantrips) expect([classId, id, getSpell(id)?.level, list.has(id)]).toEqual([classId, id, 0, true]);
      for (const id of row.level1) expect([classId, id, getSpell(id)?.level, list.has(id)]).toEqual([classId, id, 1, true]);
    }
  });

  it('subclass casters (Eldritch Knight, Arcane Trickster) recommend Wizard-list spells', () => {
    const subs: Record<string, RecommendedSpells> = RECOMMENDED_SUBCLASS_SPELLS;
    const wizard = new Set(spellsForClass('wizard').map((s) => s.id as string));
    expect(names(subs.eldritchKnight.cantrips)).toEqual(['Ray of Frost', 'Shocking Grasp']);
    expect(names(subs.eldritchKnight.level1)).toEqual(['Burning Hands', 'Jump', 'Shield']);
    expect(names(subs.arcaneTrickster.cantrips)).toEqual(['Mind Sliver', 'Minor Illusion']);
    expect(names(subs.arcaneTrickster.level1)).toEqual(['Charm Person', 'Disguise Self', 'Fog Cloud']);
    for (const row of Object.values(subs)) for (const id of [...row.cantrips, ...row.level1]) expect(wizard.has(id)).toBe(true);
  });
});
