import { describe, expect, it } from 'vitest';
import { BACKGROUND_LIST, getBackground } from '../../data/backgrounds';
import { CLASS_LIST } from '../../data/classes';
import { getEquipment } from '../../data/equipment';
import { getWeapon } from '../../data/weapons';
import { getArmor } from '../../data/armor';
import type { Character, InventoryItem } from '../../types/character';
import { createCharacter } from '../../storage/character-store';
import {
  BACKGROUND_PICK_PREFIX,
  applyBackground,
  backgroundEquipmentPicks,
  backgroundPickEntries,
} from '../backgrounds';
import { creationOpenItems } from '../creation-open-items';
import { resolveEquipment } from '../equipment-resolver';
import { carriedWeightBreakdown } from '../encumbrance';
import {
  classEquipmentOptions,
  grantStartingEquipment,
  optionChoiceEntries,
  entryChoiceOptions,
  resolveOptionItems,
} from '../starting-equipment';
import { equippedWeapons, isProficient } from '../attacks';

const nameOf = (i: InventoryItem): string =>
  i.name ??
  (i.catalogId ? (getWeapon(i.catalogId)?.name ?? getArmor(i.catalogId)?.name ?? getEquipment(i.catalogId)?.name) : undefined) ??
  '?';

const base = (): Character => ({ ...createCharacter('T'), level: 1 }) as Character;

function bgItems(id: string, tool: string | undefined, picks: Record<string, string> = {}): InventoryItem[] {
  const bg = getBackground(id)!;
  const [a, b] = bg.abilities;
  const c = applyBackground(
    base(),
    id as never,
    {
      abilityAllocation: [
        { ability: a, amount: 2 },
        { ability: b, amount: 1 },
      ] as never,
      toolProficiency: tool ?? bg.tool.id,
      equipmentChoice: 'A',
      equipmentPicks: picks,
    },
    0,
  );
  return c.inventory ?? [];
}

// What each background package should hold for the picks below (PHB 2024 pp.178-185).
const TOOL_FOR: Record<string, string | undefined> = {
  artisan: "Smith's Tools",
  entertainer: 'Lute',
  guard: 'Dragonchess Set',
  noble: 'Playing Cards',
  soldier: 'Dice Set',
};
const PICKS_FOR: Record<string, Record<string, string>> = {
  acolyte: { 'Holy Symbol': 'Holy Symbol (Amulet)' },
  wayfarer: { 'Gaming Set (any)': 'Three-Dragon Ante Set' },
};

describe('FEAT-006 background packages (BG-11, BG-12, BG-13)', () => {
  for (const bg of BACKGROUND_LIST) {
    it(`${bg.id}: every package item is a real catalog item with a name, weight and cost`, () => {
      const items = bgItems(bg.id, TOOL_FOR[bg.id], PICKS_FOR[bg.id]);
      expect(items.length).toBeGreaterThanOrEqual(bg.equipment.packageItems.length);
      for (const item of items) {
        expect(item.catalogId, `${bg.id}: ${nameOf(item)} fell back to a custom item`).toBeTruthy();
      }
    });
  }

  it('Artisan and Entertainer get the tool or instrument chosen for the proficiency', () => {
    expect(bgItems('artisan', "Smith's Tools").map(nameOf)).toContain("Smith's Tools");
    expect(bgItems('artisan', "Smith's Tools").map(nameOf)).not.toContain("Artisan's Tools");
    expect(bgItems('entertainer', 'Lute').map(nameOf)).toContain('Lute');
  });

  it('Guard, Noble and Soldier get the chosen Gaming Set; Wayfarer picks one of four', () => {
    expect(bgItems('guard', 'Dragonchess Set').map(nameOf)).toContain('Dragonchess Set');
    expect(bgItems('noble', 'Playing Cards').map(nameOf)).toContain('Playing Cards');
    expect(bgItems('soldier', 'Dice Set').map(nameOf)).toContain('Dice Set');
    const wayfarer = getBackground('wayfarer')!;
    expect(backgroundPickEntries(wayfarer)).toEqual(['Gaming Set (any)']);
    expect(entryChoiceOptions('Gaming Set (any)')).toEqual([
      'Dice Set',
      'Dragonchess Set',
      'Playing Cards',
      'Three-Dragon Ante Set',
    ]);
    expect(bgItems('wayfarer', undefined, { 'Gaming Set (any)': 'Dice Set' }).map(nameOf)).toContain('Dice Set');
    expect(bgItems('wayfarer', undefined).map(nameOf)).not.toContain('Dice Set');
  });

  it('Acolyte keeps its picked Holy Symbol; same-as-above backgrounds owe no extra pick', () => {
    expect(backgroundPickEntries(getBackground('acolyte')!)).toEqual(['Holy Symbol']);
    expect(bgItems('acolyte', undefined, { 'Holy Symbol': 'Holy Symbol (Amulet)' }).map(nameOf)).toContain(
      'Holy Symbol (Amulet)',
    );
    for (const id of ['artisan', 'entertainer', 'guard', 'noble', 'soldier']) {
      expect(backgroundPickEntries(getBackground(id)!), id).toEqual([]);
    }
  });

  it('Hermit and Scribe oil is 3 flasks; Parchment is a count of sheets', () => {
    const hermit = bgItems('hermit', undefined);
    expect(hermit.find((i) => nameOf(i) === 'Oil')?.quantity).toBe(3);
    expect(bgItems('scribe', undefined).find((i) => nameOf(i) === 'Oil')?.quantity).toBe(3);
    expect(bgItems('scribe', undefined).find((i) => nameOf(i) === 'Parchment')?.quantity).toBe(12);
    expect(bgItems('sage', undefined).find((i) => nameOf(i) === 'Parchment')?.quantity).toBe(8);
    expect(bgItems('acolyte', undefined, PICKS_FOR.acolyte).find((i) => nameOf(i) === 'Parchment')?.quantity).toBe(10);
  });

  it('background items carry the PHB weight and cost (p.223)', () => {
    const expected: Record<string, [number, number]> = {
      Lamp: [1, 0.5],
      Costume: [4, 5],
      'Clothes, Fine': [6, 15],
      "Clothes, Traveler's": [4, 2],
      Tent: [20, 2],
      Perfume: [0, 5],
      Mirror: [0.5, 5],
      Shovel: [5, 2],
      'Pot, Iron': [10, 2],
      Manacles: [6, 2],
      'Lantern, Hooded': [2, 5],
      'Forgery Kit': [5, 15],
    };
    for (const [name, [weight, cost]] of Object.entries(expected)) {
      const entry = resolveEquipment(name).find((r) => r.kind === 'equipment');
      const data = entry && entry.kind === 'equipment' && entry.item.catalogId ? getEquipment(entry.item.catalogId) : undefined;
      expect(data?.weightLb, name).toBe(weight);
      expect(data?.costGp, name).toBe(cost);
    }
    expect(resolveEquipment('Hooded Lantern')[0]).toMatchObject({ kind: 'equipment' });
    expect(resolveEquipment("Traveler's Clothes")).toHaveLength(1);
  });

  it('background picks round-trip through the wizard pick record', () => {
    const picks = { [`${BACKGROUND_PICK_PREFIX}Holy Symbol`]: 'Holy Symbol (Amulet)', 'Musical Instrument': 'Lute' };
    expect(backgroundEquipmentPicks(picks)).toEqual({ 'Holy Symbol': 'Holy Symbol (Amulet)' });
  });

  it('an unpicked Holy Symbol or Gaming Set is listed as still open', () => {
    const [a, b] = getBackground('wayfarer')!.abilities;
    const c = applyBackground(
      base(),
      'wayfarer',
      { abilityAllocation: [{ ability: a, amount: 2 }, { ability: b, amount: 1 }] as never, equipmentChoice: 'A' },
      0,
    );
    const open = creationOpenItems(c, { classPicks: {} });
    expect(open.some((o) => o.id === 'background-equipment-Gaming Set (any)')).toBe(true);
    const done = creationOpenItems(c, { classPicks: { [`${BACKGROUND_PICK_PREFIX}Gaming Set (any)`]: 'Dice Set' } });
    expect(done.some((o) => o.id === 'background-equipment-Gaming Set (any)')).toBe(false);
  });

  it('old saves without equipmentPicks apply exactly as before', () => {
    const bg = getBackground('guard')!;
    const [a, b] = bg.abilities;
    const c = applyBackground(
      base(),
      'guard',
      { abilityAllocation: [{ ability: a, amount: 2 }, { ability: b, amount: 1 }] as never, equipmentChoice: 'A' },
      0,
    );
    expect(c.inventory?.length).toBeGreaterThan(0);
  });
});

describe('FEAT-006 class equipment (DRUI-06, WIZA-07, RANG-06, WIZA-06)', () => {
  const pickFirst = (classId: string, option: 'A' | 'B') => {
    const opt = classEquipmentOptions(classId).find((o) => o.id === option)!;
    const picks: Record<string, string> = {};
    for (const entry of optionChoiceEntries(opt)) picks[entry] = entryChoiceOptions(entry)![0];
    return { opt, picks };
  };

  it('every class option A item resolves to a catalog item', () => {
    for (const cls of CLASS_LIST) {
      const { opt, picks } = pickFirst(cls.id, 'A');
      const { items, missing } = resolveOptionItems(opt, picks);
      expect(missing, cls.id).toEqual([]);
      for (const item of items) expect(item.catalogId, `${cls.id}: ${nameOf(item)}`).toBeTruthy();
    }
  });

  it('Druid and Wizard staff focus is a Quarterstaff weapon that is also the focus', () => {
    for (const [classId, note] of [
      ['druid', 'Also your Druidic Focus'],
      ['wizard', 'Also your Arcane Focus'],
    ] as const) {
      const { opt, picks } = pickFirst(classId, 'A');
      const staff = resolveOptionItems(opt, picks).items.find((i) => i.catalogId === 'quarterstaff');
      expect(staff, classId).toMatchObject({ kind: 'weapon', quantity: 1, notes: note });
    }
  });

  it('a Druid with the staff has a Quarterstaff attack row', () => {
    const { opt, picks } = pickFirst('druid', 'A');
    const items = resolveOptionItems(opt, picks).items;
    const staff = items.find((i) => i.catalogId === 'quarterstaff')!;
    const c = {
      ...base(),
      classes: [{ id: 'druid', level: 1 }],
      inventory: items,
      equipped: { weaponItemIds: [staff.id] },
    } as unknown as Character;
    expect(equippedWeapons(c).some((w) => w.weapon.id === 'quarterstaff')).toBe(true);
    expect(isProficient(c, staff)).toBe(true);
  });

  it('Ranger focus is printed and resolved as a sprig of mistletoe, not a free choice', () => {
    const opt = classEquipmentOptions('ranger').find((o) => o.id === 'A')!;
    expect(opt.entries).toContain('Druidic Focus (sprig of mistletoe)');
    expect(optionChoiceEntries(opt)).toEqual([]);
    const items = resolveOptionItems(opt, {}).items;
    expect(items.map(nameOf)).toContain('Druidic Focus (Sprig of Mistletoe)');
  });

  it('Wizard option B still gets the Spellbook; option A has exactly one', () => {
    for (const option of ['A', 'B'] as const) {
      const { opt, picks } = pickFirst('wizard', option);
      const granted = resolveOptionItems(opt, picks).items;
      const c = grantStartingEquipment(
        { ...base(), classes: [{ id: 'wizard', level: 1 }] } as unknown as Character,
        { items: granted, goldGp: opt.goldGp, spentCopper: 0 },
      );
      expect((c.inventory ?? []).filter((i) => i.catalogId === 'spellbook'), option).toHaveLength(1);
    }
  });

  it('other classes do not get a Spellbook', () => {
    const c = grantStartingEquipment({ ...base(), classes: [{ id: 'fighter', level: 1 }] } as unknown as Character, {
      items: [],
      goldGp: 0,
      spentCopper: 0,
    });
    expect((c.inventory ?? []).some((i) => i.catalogId === 'spellbook')).toBe(false);
  });
});

describe('FEAT-006 packs (BARB-06, BARD-07, CLER-06, FLOW-27)', () => {
  const PACKS = ['burglars-pack', 'diplomats-pack', 'dungeoneers-pack', 'entertainers-pack', 'explorers-pack', 'priests-pack', 'scholars-pack'];
  // Printed pack weights, PHB 2024 p.223 Adventuring Gear table.
  const WEIGHT: Record<string, number> = {
    'burglars-pack': 42,
    'diplomats-pack': 39,
    'dungeoneers-pack': 55,
    'entertainers-pack': 58.5,
    'explorers-pack': 55,
    'priests-pack': 29,
    'scholars-pack': 22,
  };

  it('every pack is one item whose description lists the full contents', () => {
    for (const id of PACKS) {
      const e = getEquipment(id)!;
      expect(e.weightLb, id).toBe(WEIGHT[id]);
      expect(e.description, id).toMatch(/Tinderbox/);
      expect(e.description?.endsWith('.'), id).toBe(true);
      const resolved = resolveEquipment(e.name);
      expect(resolved).toHaveLength(1);
    }
  });

  it('a character holding a pack carries the printed pack weight', () => {
    const [pack] = resolveEquipment("Explorer's Pack");
    if (pack.kind === 'choice') throw new Error('unexpected choice');
    const c = { ...base(), inventory: [pack.item] } as Character;
    expect(carriedWeightBreakdown(c).total).toBe(55);
  });
});
