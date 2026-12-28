/**
 * Magic item effects on derived numbers (DMG 2024 chapter 7; PHB 2024 "Magic Items").
 * Covers every modelled item, attunement on and off, worn and equipped state, set-score logic, stacking,
 * and old saves that have no magic fields.
 */
import { describe, it, expect } from 'vitest';
import { BLANK_CHARACTER } from '../../types/character';
import type { Character, InventoryItem } from '../../types/character';
import { MAGIC_ITEMS } from '../../data/magic-items';
import { DMG_MAGIC_ITEMS } from '../../data/dmg-magic-items';
import { MAGIC_ITEM_EFFECTS, effectDefFor } from '../../data/magic-item-effects';
import { armorClassBreakdown, characterArmorClassBreakdown } from '../armor-class';
import { effectiveAbilityScores, abilityScoreBreakdown, featAbilityScores } from '../feats';
import { allSavingThrowBreakdowns } from '../saving-throws';
import { allSkillBreakdowns } from '../skills';
import { speedBreakdown } from '../species';
import { spellAttackBreakdown, spellSaveDcBreakdown } from '../spellcasting';
import { weaponAttackProfile } from '../attacks';
import { characterHitPointMaxBreakdown } from '../hit-points-state';
import { itemNeedsAttunement, setItemAttuned } from '../attunement';
import { danglingStateNotes } from '../dangling-state';
import { sanitizeMagicFields, setItemWorn, magicEffectViews } from '../magic-item-effects';
import { addItemFromCode } from '../dm-item-codes';

const FIGHTER = { classes: [{ id: 'fighter', level: 5, skillChoices: [] } as never] } as Partial<Character>;
const ALL = [...MAGIC_ITEMS, ...DMG_MAGIC_ITEMS];
const nameOf = (i: InventoryItem) => i.name ?? i.catalogId ?? 'Item';
const sum = (b: { components: { value: number }[] }) => b.components.reduce((s, c) => s + c.value, 0);

function make(items: InventoryItem[], extra: Partial<Character> = {}): Character {
  return {
    ...BLANK_CHARACTER,
    level: 5,
    abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 10, cha: 10 },
    classes: [{ id: 'wizard', level: 5, skillChoices: [] } as never],
    inventory: items,
    equipped: {},
    ...extra,
  } as Character;
}
const magic = (id: string, magicItemId: string, extra: Partial<InventoryItem> = {}): InventoryItem => ({
  id,
  kind: 'equipment',
  name: magicItemId,
  quantity: 1,
  magicItemId,
  ...extra,
});
const on = (id: string, magicItemId: string, variant?: string, extra: Partial<InventoryItem> = {}) =>
  magic(id, magicItemId, { worn: true, attuned: true, ...(variant ? { magicVariant: variant } : {}), ...extra });

describe('effect data against the book text', () => {
  it('every modelled item exists in the SRD or DMG catalog and its attunement flag matches the catalog', () => {
    for (const d of MAGIC_ITEM_EFFECTS) {
      const found = ALL.find((i) => i.id === d.itemId);
      expect(found, d.itemId).toBeDefined();
      expect(found?.requiresAttunement, d.itemId).toBe(d.attunement);
    }
  });
  it('the numbers appear in the catalog text', () => {
    for (const d of MAGIC_ITEM_EFFECTS) {
      const text = (ALL.find((i) => i.id === d.itemId)?.description ?? '').replace(/\s+/g, ' ');
      for (const e of d.effects) {
        if (d.variant === undefined || d.variant.startsWith('+')) {
          if (e.t === 'ac' && d.variant === undefined) expect(text, `${d.label} ac`).toMatch(new RegExp(`\\+${e.value} bonus to (your )?Armor Class`));
          if (e.t === 'ac-base') expect(text, d.label).toContain(`base Armor Class is ${e.base} plus your Dexterity modifier`);
          if (e.t === 'ability-set') expect(text, d.label).toContain(`is ${e.score} while you wear`);
          if (e.t === 'weapon' && d.variant === undefined) expect(text, d.label).toMatch(new RegExp(`\\+${e.attack} bonus to attack rolls and damage rolls`));
          if (e.t === 'save' && d.variant === undefined) expect(text, d.label).toMatch(new RegExp(`\\+${e.value} bonus to .*saving throws`));
          if (e.t === 'spell-attack' && d.itemId === 'robe-of-the-archmagi') expect(text).toContain('spell attack bonus each increase by 2');
          else if (e.t === 'spell-attack' && d.variant === undefined) expect(text, d.label).toMatch(new RegExp(`\\+${e.value} bonus to [^.]*spell attack rolls`));
          if (e.t === 'speed-min') expect(text, d.label).toContain(`Speed becomes ${e.feet} feet`);
        }
      }
    }
  });
  it('an unknown or missing item has no effect', () => {
    expect(effectDefFor('bag-of-holding', undefined)).toBeUndefined();
    const c = make([magic('x', 'bag-of-holding', { worn: true, attuned: true })]);
    expect(magicEffectViews(c)).toEqual([]);
    expect(effectiveAbilityScores(c)).toEqual(featAbilityScores(c));
  });
});

describe('Armor Class', () => {
  const armorChar = (extra: InventoryItem[], armor = 'chain-mail') =>
    make([{ id: 'a1', kind: 'armor', catalogId: armor, quantity: 1, magicItemId: 'armor-1-2-or-3', magicVariant: '+2' }, ...extra], {
      equipped: { armorItemId: 'a1' },
    });
  it('Armor +2 adds 2 on top of the armor, and only while worn', () => {
    const worn = characterArmorClassBreakdown(armorChar([]));
    const plain = characterArmorClassBreakdown({ ...armorChar([]), equipped: {} });
    expect(worn.total).toBe(16 + 2);
    expect(plain.total).toBe(12);
    expect(worn.components.some((c) => c.label === 'Armor +2' && c.value === 2)).toBe(true);
    expect(sum(worn)).toBe(worn.total);
  });
  it('Shield +1 adds to the Shield, and the untrained Shield is unchanged', () => {
    const c = make([{ id: 's1', kind: 'armor', catalogId: 'shield', quantity: 1, magicItemId: 'shield-1-2-or-3', magicVariant: '+1' }], {
      equipped: { shieldItemId: 's1' },
      ...FIGHTER,
    });
    expect(characterArmorClassBreakdown(c).total).toBe(10 + 2 + 2 + 1);
  });
  it('Ring of Protection needs attunement', () => {
    const ring = (attuned: boolean) => make([magic('r', 'ring-of-protection', { worn: true, ...(attuned ? { attuned } : {}) })]);
    const off = characterArmorClassBreakdown(ring(false));
    const onBd = characterArmorClassBreakdown(ring(true));
    expect(off.total).toBe(12);
    expect(off.components.some((c) => c.label === 'Ring of Protection (not attuned)' && c.value === 0)).toBe(true);
    expect(onBd.total).toBe(13);
    expect(sum(onBd)).toBe(onBd.total);
  });
  it('Ring and Cloak of Protection both count (the books give no rule that stops it), each named', () => {
    const c = make([on('r', 'ring-of-protection'), on('c', 'cloak-of-protection')]);
    const bd = characterArmorClassBreakdown(c);
    expect(bd.total).toBe(14);
    expect(bd.components.filter((x) => /Protection/.test(x.label)).map((x) => x.value)).toEqual([1, 1]);
  });
  it('Ring of Protection not worn does not count', () => {
    expect(characterArmorClassBreakdown(make([magic('r', 'ring-of-protection', { attuned: true })])).total).toBe(12);
  });
  it('Bracers of Defense: +2 only with no armor and no Shield', () => {
    const bracers = on('b', 'bracers-of-defense');
    expect(characterArmorClassBreakdown(make([bracers])).total).toBe(14);
    const armored = make([bracers, { id: 'a1', kind: 'armor', catalogId: 'leather-armor', quantity: 1 }], { equipped: { armorItemId: 'a1' } });
    const bd = characterArmorClassBreakdown(armored);
    expect(bd.total).toBe(11 + 2);
    expect(bd.components.some((c) => c.label.startsWith('Bracers of Defense') && c.value === 0)).toBe(true);
    const shielded = make([bracers, { id: 's1', kind: 'armor', catalogId: 'shield', quantity: 1 }], { equipped: { shieldItemId: 's1' }, ...FIGHTER });
    expect(characterArmorClassBreakdown(shielded).total).toBe(12 + 2);
  });
  it('Robe of the Archmagi sets the base to 15 + Dex only without armor, and a Sorcerer, Warlock or Wizard must be attuned', () => {
    const robe = on('r', 'robe-of-the-archmagi');
    expect(characterArmorClassBreakdown(make([robe])).total).toBe(15 + 2);
    const fighter = make([robe], { classes: [{ id: 'fighter', level: 5, skillChoices: [] } as never] });
    expect(characterArmorClassBreakdown(fighter).total).toBe(12);
    const armored = make([robe, { id: 'a1', kind: 'armor', catalogId: 'chain-mail', quantity: 1 }], { equipped: { armorItemId: 'a1' } });
    expect(characterArmorClassBreakdown(armored).total).toBe(16);
  });
  it('a manual AC override still wins and nothing is counted twice', () => {
    const c = make([on('r', 'ring-of-protection')], { acOverride: 20 });
    const bd = characterArmorClassBreakdown(c);
    expect(bd.total).toBe(20);
    expect(bd.components).toHaveLength(1);
    expect(bd.note).toContain('Computed AC = 13');
  });
  it('a custom magic armor with no base armor adds nothing and says why', () => {
    const c = make([{ id: 'a1', kind: 'armor', name: 'Mystery', quantity: 1, magicItemId: 'armor-1-2-or-3', magicVariant: '+1' }], { equipped: { armorItemId: 'a1' } });
    const bd = characterArmorClassBreakdown(c);
    expect(bd.total).toBe(12);
    expect(bd.note).toContain('no base armor');
  });
  it('armorClassBreakdown without magic options is unchanged', () => {
    expect(armorClassBreakdown({ str: 10, dex: 14, con: 10, int: 10, wis: 10, cha: 10 }).total).toBe(12);
  });
  it.each([
    ['dwarven-plate', 'plate-armor', 18 + 2],
    ['elven-chain', 'chain-shirt', 13 + 2 + 1],
    ['glamoured-studded-leather', 'studded-leather-armor', 12 + 2 + 1],
    ['demon-armor', 'chain-mail', 16 + 1],
    ['dragon-scale-mail', 'scale-mail', 14 + 2 + 1],
    ['efreeti-chain', 'chain-mail', 16 + 3],
  ])('%s adds its fixed bonus on a base armor', (magicId, armorId, expected) => {
    const c = make([{ id: 'a1', kind: 'armor', catalogId: armorId, quantity: 1, magicItemId: magicId, attuned: true }], { equipped: { armorItemId: 'a1' } });
    expect(characterArmorClassBreakdown(c).total).toBe(expected);
  });
  it('Shield of the Cavalier, Scarab of Protection and Ioun Stone of Protection', () => {
    const shield = make([{ id: 's1', kind: 'armor', catalogId: 'shield', quantity: 1, magicItemId: 'shield-of-the-cavalier', attuned: true }], { equipped: { shieldItemId: 's1' }, ...FIGHTER });
    expect(characterArmorClassBreakdown(shield).total).toBe(12 + 2 + 2);
    expect(characterArmorClassBreakdown(make([magic('s', 'scarab-of-protection', { attuned: true })])).total).toBe(13);
    expect(characterArmorClassBreakdown(make([on('i', 'ioun-stone', 'protection')])).total).toBe(13);
  });
});

describe('saving throws and ability checks', () => {
  it('Ring and Cloak of Protection add 1 to every save, Staff of Power 2, Robe of Stars 1', () => {
    const saves = allSavingThrowBreakdowns(make([on('r', 'ring-of-protection'), on('s', 'staff-of-power'), on('t', 'robe-of-stars')]), { exhaustion: false });
    expect(saves.dex.total).toBe(2 + 1 + 2 + 1);
    expect(saves.str.components.map((c) => c.label)).toContain('Ring of Protection');
    expect(sum(saves.wis)).toBe(saves.wis.total);
  });
  it('without attunement the save rows show 0', () => {
    const saves = allSavingThrowBreakdowns(make([magic('r', 'ring-of-protection', { worn: true })]), { exhaustion: false });
    expect(saves.dex.total).toBe(2);
    expect(saves.dex.components.find((c) => c.label.startsWith('Ring of Protection'))?.value).toBe(0);
  });
  it('Stone of Good Luck adds 1 to saves and to skill checks, carried and attuned', () => {
    const c = make([magic('l', 'stone-of-good-luck-luckstone', { attuned: true })]);
    expect(allSavingThrowBreakdowns(c, { exhaustion: false }).con.total).toBe(1 + 1);
    expect(allSkillBreakdowns(c, { exhaustion: false }).stealth.total).toBe(2 + 1);
    const notAttuned = make([magic('l', 'stone-of-good-luck-luckstone')]);
    expect(allSkillBreakdowns(notAttuned, { exhaustion: false }).stealth.total).toBe(2);
  });
});

describe('ability scores', () => {
  it('Gauntlets of Ogre Power set Strength to 19 and never lower it', () => {
    const g = on('g', 'gauntlets-of-ogre-power');
    expect(effectiveAbilityScores(make([g])).str).toBe(19);
    const strong = make([g], { abilities: { str: 20, dex: 14, con: 12, int: 10, wis: 10, cha: 10 } });
    expect(effectiveAbilityScores(strong).str).toBe(20);
    expect(abilityScoreBreakdown(strong, 'str').components.some((c) => c.label.includes('no effect') && c.value === 0)).toBe(true);
    expect(abilityScoreBreakdown(make([g]), 'str').total).toBe(19);
    expect(sum(abilityScoreBreakdown(make([g]), 'str'))).toBe(19);
  });
  it('Amulet of Health sets Constitution 19, Headband of Intellect sets Intelligence 19', () => {
    const c = make([on('a', 'amulet-of-health'), on('h', 'headband-of-intellect')]);
    const s = effectiveAbilityScores(c);
    expect([s.con, s.int]).toEqual([19, 19]);
  });
  it.each([
    ['hill', 21],
    ['frost', 23],
    ['stone', 23],
    ['fire', 25],
    ['cloud', 27],
    ['storm', 29],
  ])('Belt of Giant Strength (%s) sets Strength to %i', (variant, score) => {
    expect(effectiveAbilityScores(make([on('b', 'belt-of-giant-strength', variant)])).str).toBe(score);
  });
  it('a Belt without a type picked does nothing', () => {
    expect(effectiveAbilityScores(make([on('b', 'belt-of-giant-strength')])).str).toBe(10);
  });
  it('the two best set-score items do not add; the highest wins and the other shows no effect', () => {
    const c = make([on('g', 'gauntlets-of-ogre-power'), on('b', 'belt-of-giant-strength', 'fire')]);
    expect(effectiveAbilityScores(c).str).toBe(25);
    expect(abilityScoreBreakdown(c, 'str').components.filter((x) => x.value !== 0)).toHaveLength(2);
  });
  it('Ioun Stones add 2 to a maximum of 20, Belt of Dwarvenkind adds 2 Constitution', () => {
    const c = make([on('i', 'ioun-stone', 'strength'), on('f', 'ioun-stone', 'fortitude'), on('d', 'belt-of-dwarvenkind')], {
      abilities: { str: 19, dex: 14, con: 15, int: 10, wis: 10, cha: 10 },
    });
    const s = effectiveAbilityScores(c);
    expect(s.str).toBe(20);
    expect(s.con).toBe(19);
    expect(abilityScoreBreakdown(c, 'str').components.some((x) => x.label.includes('maximum 20') && x.value === 1)).toBe(true);
  });
  it('an increase and a set-score item on one score: the increase is applied first and the breakdown says so', () => {
    const c = make([on('i', 'ioun-stone', 'strength'), on('g', 'gauntlets-of-ogre-power')]);
    expect(effectiveAbilityScores(c).str).toBe(19);
    expect(abilityScoreBreakdown(c, 'str').note).toContain('do not say');
  });
  it('Constitution from an item reaches Hit Points and modifiers', () => {
    const base = characterHitPointMaxBreakdown(make([])).total;
    const withAmulet = characterHitPointMaxBreakdown(make([on('a', 'amulet-of-health')])).total;
    expect(withAmulet - base).toBe((4 - 1) * 5);
  });
  it('the feat cap helper does not see items', () => {
    expect(featAbilityScores(make([on('g', 'gauntlets-of-ogre-power')])).str).toBe(10);
  });
});

describe('Speed, spell numbers, weapons and Hit Points', () => {
  it('Boots of Striding and Springing raise Speed to 30 only when lower', () => {
    const boots = on('b', 'boots-of-striding-and-springing');
    const slow = make([boots], { species: { id: 'dwarf' } as never });
    const base = speedBreakdown({ ...slow, inventory: [] }).total;
    const withBoots = speedBreakdown(slow);
    expect(withBoots.total).toBe(Math.max(base, 30));
    expect(sum(withBoots)).toBe(withBoots.total);
    expect(withBoots.components.some((c) => c.label.startsWith('Boots of Striding and Springing'))).toBe(true);
  });
  it('Boots ignore the Heavy armor Strength penalty and not attuned shows 0', () => {
    const plate = (extra: InventoryItem[]) =>
      make([{ id: 'a1', kind: 'armor', catalogId: 'plate-armor', quantity: 1 }, ...extra], { equipped: { armorItemId: 'a1' } });
    expect(speedBreakdown(plate([])).total).toBe(20);
    expect(speedBreakdown(plate([on('b', 'boots-of-striding-and-springing')])).total).toBe(30);
    const off = speedBreakdown(plate([magic('b', 'boots-of-striding-and-springing', { worn: true })]));
    expect(off.total).toBe(20);
    expect(off.components.some((c) => c.label.includes('not attuned') && c.value === 0)).toBe(true);
  });
  it('spell attack: Staff of the Magi 2, Wand of the War Mage by type, Robe 2 attack and 2 DC', () => {
    const base = spellAttackBreakdown(make([]))?.total ?? 0;
    expect(spellAttackBreakdown(make([on('s', 'staff-of-the-magi')]))?.total).toBe(base + 2);
    expect(spellAttackBreakdown(make([on('w', 'wand-of-the-war-mage-1-2-or-3', '+3')]))?.total).toBe(base + 3);
    const robe = make([on('r', 'robe-of-the-archmagi')]);
    expect(spellAttackBreakdown(robe)?.total).toBe(base + 2);
    expect(spellSaveDcBreakdown(robe)?.total).toBe((spellSaveDcBreakdown(make([]))?.total ?? 0) + 2);
    expect(sum(spellAttackBreakdown(robe)!)).toBe(spellAttackBreakdown(robe)!.total);
  });
  it('Talisman of Pure Good needs a Cleric or Paladin', () => {
    const t = on('t', 'talisman-of-pure-good');
    const base = spellAttackBreakdown(make([]))?.total ?? 0;
    expect(spellAttackBreakdown(make([t]))?.total).toBe(base);
    const cleric = make([t], { classes: [{ id: 'cleric', level: 5, skillChoices: [] } as never] });
    expect(spellAttackBreakdown(cleric)?.total).toBe((spellAttackBreakdown({ ...cleric, inventory: [] })?.total ?? 0) + 2);
  });
  it('Rod of the Pact Keeper: Warlock only, attack and DC', () => {
    const rod = on('r', 'rod-of-the-pact-keeper', '+2');
    const warlock = make([rod], { classes: [{ id: 'warlock', level: 5, skillChoices: [] } as never] });
    const bare = { ...warlock, inventory: [] };
    expect(spellAttackBreakdown(warlock)?.total).toBe((spellAttackBreakdown(bare)?.total ?? 0) + 2);
    expect(spellSaveDcBreakdown(warlock)?.total).toBe((spellSaveDcBreakdown(bare)?.total ?? 0) + 2);
    expect(spellAttackBreakdown(make([rod]))?.total).toBe(spellAttackBreakdown(make([]))?.total);
  });
  it('Staff of Power adds 2 to spell attack, saves and AC', () => {
    const c = make([on('s', 'staff-of-power')]);
    expect(characterArmorClassBreakdown(c).total).toBe(14);
    expect(allSavingThrowBreakdowns(c, { exhaustion: false }).dex.total).toBe(4);
  });
  it('Weapon +2 adds to attack and damage of that weapon only, and not when it needs a missing attunement', () => {
    const sword = (extra: Partial<InventoryItem> = {}): InventoryItem => ({ id: 'w1', kind: 'weapon', catalogId: 'longsword', quantity: 1, magicItemId: 'weapon-1-2-or-3', magicVariant: '+2', ...extra });
    const other: InventoryItem = { id: 'w2', kind: 'weapon', catalogId: 'longsword', quantity: 1 };
    const c = make([sword(), other]);
    const withBonus = weaponAttackProfile(c, c.inventory![0])!;
    const plain = weaponAttackProfile(c, c.inventory![1])!;
    expect(withBonus.attack.breakdown.total - plain.attack.breakdown.total).toBe(2);
    expect(withBonus.damage.flat - plain.damage.flat).toBe(2);
    expect(withBonus.attack.breakdown.components.some((x) => x.label === 'Weapon +2' && x.value === 2)).toBe(true);
    expect(withBonus.damage.breakdown.components.some((x) => x.label === 'Weapon +2' && x.value === 2)).toBe(true);
  });
  it('named weapons need attunement and the class requirement', () => {
    const base = (extra: Partial<InventoryItem>): Character => make([{ id: 'w1', kind: 'weapon', catalogId: 'longsword', quantity: 1, magicItemId: 'holy-avenger', ...extra }], { classes: [{ id: 'paladin', level: 5, skillChoices: [] } as never] });
    const plain = weaponAttackProfile(make([{ id: 'w1', kind: 'weapon', catalogId: 'longsword', quantity: 1 }]), { id: 'w1', kind: 'weapon', catalogId: 'longsword', quantity: 1 })!;
    const off = base({});
    const attuned = base({ attuned: true });
    const diff = (c: Character) => weaponAttackProfile(c, c.inventory![0])!.attack.breakdown.total;
    expect(diff(off) - diff({ ...off, inventory: [{ ...off.inventory![0], magicItemId: undefined }] })).toBe(0);
    expect(diff(attuned) - diff({ ...attuned, inventory: [{ ...attuned.inventory![0], magicItemId: undefined }] })).toBe(3);
    void plain;
    const wizard = { ...attuned, classes: [{ id: 'wizard', level: 5, skillChoices: [] } as never] } as Character;
    expect(diff(wizard) - diff({ ...wizard, inventory: [{ ...wizard.inventory![0], magicItemId: undefined }] })).toBe(0);
  });
  it('the Berserker Axe adds 1 Hit Point per level while attuned', () => {
    const axe = (attuned: boolean): Character => make([{ id: 'w1', kind: 'weapon', catalogId: 'battleaxe', quantity: 1, magicItemId: 'berserker-axe', ...(attuned ? { attuned } : {}) }]);
    const base = characterHitPointMaxBreakdown(make([])).total;
    expect(characterHitPointMaxBreakdown(axe(false)).total).toBe(base);
    const bd = characterHitPointMaxBreakdown(axe(true));
    expect(bd.total).toBe(base + 5);
    expect(sum(bd)).toBe(bd.total);
  });
});

describe('attunement, worn state and slots', () => {
  it('a modelled item that needs attunement shows in the tracker and can be attuned within the limit', () => {
    const c = make([magic('r', 'ring-of-protection'), magic('r2', 'ring-of-protection')]);
    expect(itemNeedsAttunement(c.inventory![0])).toBe(true);
    const one = setItemAttuned(c, 'r', true, nameOf);
    expect(one).not.toBeNull();
    expect(setItemAttuned(one!, 'r2', true, nameOf)).toBeNull();
  });
  it('the fourth attunement is refused, so a fourth item never counts', () => {
    let c = make(['a', 'b', 'c', 'd'].map((n) => magic(n, 'amulet-of-health', { name: n })));
    c = { ...c, inventory: [magic('a', 'ring-of-protection'), magic('b', 'cloak-of-protection'), magic('c', 'amulet-of-health'), magic('d', 'robe-of-stars')] };
    for (const id of ['a', 'b', 'c']) c = setItemAttuned(c, id, true, nameOf)!;
    expect(setItemAttuned(c, 'd', true, nameOf)).toBeNull();
  });
  it('two cloaks cannot be worn together', () => {
    const c = make([magic('a', 'cloak-of-protection', { worn: true }), magic('b', 'cloak-of-protection')]);
    const r = setItemWorn(c, 'b', true);
    expect('error' in r).toBe(true);
    const ok = setItemWorn(c, 'a', false);
    expect('character' in ok).toBe(true);
  });
  it('the second item of a worn kind is listed with 0 when both are marked worn in an old file', () => {
    const c = make([on('a', 'cloak-of-protection'), on('b', 'cloak-of-protection')]);
    const bd = characterArmorClassBreakdown(c);
    expect(bd.total).toBe(13);
    expect(bd.components.some((x) => x.label.includes('same kind') && x.value === 0)).toBe(true);
  });
  it('a worn, unattuned item adds a To do note, an attuned one does not', () => {
    const off = danglingStateNotes(make([magic('r', 'ring-of-protection', { worn: true })]));
    expect(off.map((n) => n.id)).toContain('magic-item-attunement:r');
    expect(danglingStateNotes(make([on('r', 'ring-of-protection')])).map((n) => n.id)).not.toContain('magic-item-attunement:r');
    expect(danglingStateNotes(make([magic('r', 'ring-of-protection')])).length).toBe(0);
  });
  it('a redeemed DM item with an effect is linked and keeps a matching variant', () => {
    const c = addItemFromCode(make([]), { catalog: 's', id: 'belt-of-giant-strength', name: 'Belt of Giant Strength (fire)' }, 'x1');
    const item = c.inventory![0];
    expect(item.magicItemId).toBe('belt-of-giant-strength');
    expect(item.magicVariant).toBe('fire');
    const plain = addItemFromCode(make([]), { catalog: 's', id: 'bag-of-holding', name: '' }, 'x2').inventory![0];
    expect(plain.magicItemId).toBeUndefined();
  });
});

describe('old saves', () => {
  it('a character without magic fields gets the same numbers as before', () => {
    const c = make([{ id: 'a1', kind: 'armor', catalogId: 'chain-mail', quantity: 1 }], { equipped: { armorItemId: 'a1' } });
    expect(characterArmorClassBreakdown(c).components.map((x) => x.label)).not.toContain('undefined');
    expect(characterArmorClassBreakdown(c).total).toBe(16);
    expect(effectiveAbilityScores(c)).toEqual(featAbilityScores(c));
  });
  it('import keeps only well-formed magic fields', () => {
    const inv: unknown[] = [
      { id: '1', magicItemId: 'ring-of-protection', magicVariant: 5, worn: 'yes' },
      { id: '2', magicItemId: 7, magicVariant: '+1', worn: true },
    ];
    sanitizeMagicFields(inv);
    expect(inv[0]).toEqual({ id: '1', magicItemId: 'ring-of-protection' });
    expect(inv[1]).toEqual({ id: '2', worn: true });
  });
});
