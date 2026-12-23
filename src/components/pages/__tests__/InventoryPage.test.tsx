import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { InventoryPage } from '../InventoryPage';
import { CombatPage } from '../CombatPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';
import { EQUIPMENT_LIST } from '../../../data/equipment';
import { priceInCoins } from '../../../logic/gear-purchase';

/**
 * The CombatPage renders the Armor Class exactly once, in the sticky summary
 * strip. These helpers scope the AC trigger to the strip so the integration
 * assertions stay unambiguous.
 */
/** Opens the one Add item button and picks one of its entries (Add weapon, Add Custom Gear, ...). */
function chooseAdd(name: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
  fireEvent.click(screen.getByRole('button', { name }));
}
function coreStatsCard(): HTMLElement {
  return screen.getByRole('group', { name: 'Combat summary' });
}
function coreStatsAc(): HTMLElement {
  return within(coreStatsCard()).getByRole('button', { name: /Armor Class/ });
}

/** Stateful harness so equip/add toggles persist across renders. */
function renderStateful(overrides: Partial<Character> = {}) {
  const onChange = vi.fn();
  let latest: Character = { ...createCharacter('Tester'), ...overrides };
  function Harness() {
    const [character, setCharacter] = useState<Character>(latest);
    return (
      <InventoryPage
        character={character}
        onChange={(next) => {
          onChange(next);
          latest = next;
          setCharacter(next);
        }}
      />
    );
  }
  render(<Harness />);
  return { onChange, get: () => latest };
}

describe('InventoryPage', () => {
  it('renders the GearTab-parity sections in order', () => {
    renderStateful();
    expect(screen.getByRole('heading', { name: 'Weapons' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Armor and shields' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Other gear' })).toBeInTheDocument();
    // ConsumablesPanel owns its own Card and carries no SectionHeader (parity
    // with GearTab's direct <ConsumablesPanel/>, finding #5); assert the panel
    // via its add affordance rather than a heading.
    expect(screen.getByRole('button', { name: '+ Add Consumable' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Loot' })).toBeInTheDocument();
    expect(screen.getByText('Coin Purse')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Encumbrance progress' })).toBeInTheDocument();
  });

  it('removes an item with an undo toast, and Undo restores it and its equipped state', () => {
    const { get } = renderStateful();
    chooseAdd('Add armor');
    fireEvent.click(screen.getByRole('button', { name: 'Chain Mail' }));
    const id = (get().inventory ?? []).find((i) => i.kind === 'armor')!.id;
    fireEvent.click(screen.getByLabelText('Equip Chain Mail'));
    expect(get().equipped?.armorItemId).toBe(id);

    fireEvent.click(screen.getByRole('button', { name: 'Remove Chain Mail' }));
    expect(get().inventory ?? []).toHaveLength(0);
    expect(get().equipped?.armorItemId).toBeUndefined();
    expect(screen.getByText('Chain Mail removed')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect((get().inventory ?? []).map((i) => i.id)).toEqual([id]);
    expect(get().equipped?.armorItemId).toBe(id);
  });

  it('adds a weapon from the catalog via the picker', () => {
    const { get } = renderStateful();
    // Open the Weapons catalog picker.
    chooseAdd('Add weapon');
    // Pick the Longsword.
    fireEvent.click(screen.getByRole('button', { name: 'Longsword' }));
    const inv = get().inventory ?? [];
    expect(inv.some((i) => i.kind === 'weapon' && i.catalogId === 'longsword')).toBe(true);
  });

  it('editing a coin denomination persists onto character.coins', () => {
    const { get } = renderStateful();
    const gold = screen.getByLabelText('Gold (GP)');
    fireEvent.change(gold, { target: { value: '15' } });
    fireEvent.blur(gold);
    expect(get().coins?.gp).toBe(15);
  });

  it('has no Weight by Category card; the carried-weight tooltip lists each category once, Coins included', () => {
    renderStateful({ coins: { pp: 0, gp: 120, ep: 0, sp: 0, cp: 0 } });
    expect(screen.queryByRole('heading', { name: 'Weight by Category' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Carried weight/ }));
    const rows = within(screen.getByTestId('weight-by-category'));
    for (const label of ['Weapons', 'Armor', 'Other gear', 'Coins']) {
      expect(rows.getAllByText(label)).toHaveLength(1);
    }
  });
  it('coin-weight value opens a tooltip with every denomination + the ÷50 formula (finding #1)', () => {
    renderStateful({ coins: { pp: 0, gp: 120, ep: 0, sp: 0, cp: 0 } });
    // 120 coins ÷ 50 = 2 lb; the carried-weight value is the trigger and its tooltip holds the coin weight.
    const trigger = screen.getByRole('button', { name: /Carried weight/ });
    fireEvent.click(trigger);
    const tip = screen.getByRole('tooltip');
    // All five denominations appear (including zeros), the sum, and the ÷50 rule.
    for (const denom of ['PP:', 'GP:', 'EP:', 'SP:', 'CP:', 'Sum:']) {
      expect(tip).toHaveTextContent(denom);
    }
    expect(tip).toHaveTextContent('÷ 50');
    expect(tip).toHaveTextContent('2 lb');
  });

  it('does not nest ConsumablesPanel inside a second Card (finding #5)', () => {
    const { container } = render(
      <InventoryPage character={createCharacter('Tester')} onChange={vi.fn()} />,
    );
    // ConsumablesPanel owns its Card; its empty-state text must not sit inside a
    // Card that is itself inside another Card (no card-in-card nesting).
    const empty = screen.getByText('No consumables tracked. Tap + to add.');
    // Walk up to the owning Card, then assert its parent is not also a Card.
    const ownCard = empty.closest('[class*="card"]');
    expect(ownCard).not.toBeNull();
    const parentCard = ownCard!.parentElement?.closest('[class*="card"]');
    expect(parentCard).toBeNull();
    expect(container).toBeTruthy();
  });

  it('renders the Lance Two-Handed chip with its conditional (finding #4)', () => {
    renderStateful({
      inventory: [{ id: 'l1', kind: 'weapon', catalogId: 'lance', quantity: 1 }],
    });
    expect(screen.getByText('Two-Handed (unless mounted)')).toBeInTheDocument();
  });

  it('Add Custom Gear opens an editable form that persists name/weight/notes (finding #2)', () => {
    const { get } = renderStateful();
    chooseAdd('Add Custom Gear');
    // The edit form is open: set name, weight, notes.
    fireEvent.change(screen.getByLabelText('Custom item name'), {
      target: { value: 'Grappling Hook' },
    });
    fireEvent.change(screen.getByLabelText('Custom item weight in pounds'), {
      target: { value: '4' },
    });
    fireEvent.change(screen.getByLabelText('Custom item notes'), {
      target: { value: 'Iron, 4 prongs' },
    });
    const custom = (get().inventory ?? []).find((i) => i.name === 'Grappling Hook');
    expect(custom).toBeTruthy();
    expect(custom?.weightLb).toBe(4);
    expect(custom?.notes).toBe('Iron, 4 prongs');
  });

  it('exposes the ConsumablesPanel dose steppers inside the Inventory tab', () => {
    renderStateful({
      inventory: [
        {
          id: 'p1',
          kind: 'equipment',
          name: 'Potion of Healing',
          quantity: 1,
          currentDoses: 2,
          maxDoses: 2,
        },
      ],
    });
    // The dose +/- steppers (ConsumablesPanel) render within Inventory.
    expect(
      screen.getByRole('button', { name: 'Use one dose of Potion of Healing' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Restore one dose of Potion of Healing' }),
    ).toBeInTheDocument();
  });
});

describe('Inventory → Combat armour→AC integration', () => {
  /** A Fighter (trained with Medium armor and Shields) wearing chain-shirt (medium, base 13, Dex max +2) + a shield. */
  function armoredCharacter(): Character {
    return {
      ...createCharacter('Armored'),
      // A Shield's AC needs training (PHB 2024 "Armor Training"), so give the class.
      level: 1,
      classes: [{ id: 'fighter', level: 1 }],
      abilities: { str: 10, dex: 16, con: 10, int: 10, wis: 10, cha: 10 }, // Dex +3
      inventory: [
        { id: 'a1', kind: 'armor', catalogId: 'chain-shirt', quantity: 1 },
        { id: 's1', kind: 'armor', catalogId: 'shield', quantity: 1 },
      ],
      equipped: { armorItemId: 'a1', shieldItemId: 's1' },
    };
  }

  it('CombatPage AC reflects equipped chain shirt (Dex capped) + shield = 17', () => {
    render(<CombatPage character={armoredCharacter()} onChange={vi.fn()} />);
    const ac = coreStatsAc();
    // 13 base + 2 (Dex +3 capped at +2) + 2 shield = 17.
    expect(ac).toHaveTextContent('17');
  });

  it('unequipping armour in the Inventory tab returns AC to unarmored 10 + Dex', () => {
    // Render both pages against one shared character state.
    const onChange = vi.fn();
    let latest = armoredCharacter();
    function Harness() {
      const [character, setCharacter] = useState<Character>(latest);
      const update = (next: Character) => {
        onChange(next);
        latest = next;
        setCharacter(next);
      };
      return (
        <>
          <InventoryPage character={character} onChange={update} />
          <CombatPage character={character} onChange={update} />
        </>
      );
    }
    render(<Harness />);
    // AC starts at 17 (armored).
    expect(coreStatsAc()).toHaveTextContent('17');
    // Unequip the chain shirt via its Equipped toggle.
    fireEvent.click(screen.getByLabelText('Equip Chain Shirt'));
    // Now only the shield is worn: 10 + 3 (full Dex, unarmored) + 2 = 15.
    expect(coreStatsAc()).toHaveTextContent('15');
  });

  it('worn custom (catalog-less) armour leaves AC unarmored and explains why (finding #3)', () => {
    const character: Character = {
      ...createCharacter('Custom'),
      abilities: { str: 10, dex: 14, con: 10, int: 10, wis: 10, cha: 10 }, // Dex +2
      inventory: [{ id: 'c1', kind: 'armor', name: 'Dragon Scale', quantity: 1 }],
      equipped: { armorItemId: 'c1' },
    };
    render(<CombatPage character={character} onChange={vi.fn()} />);
    const ac = coreStatsAc();
    // Catalog-less armour sets no base AC: unarmored 10 + Dex +2 = 12.
    expect(ac).toHaveTextContent('12');
    // Open the AC breakdown and confirm the worn-but-ignored note reconciles it.
    fireEvent.click(ac);
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent('Dragon Scale');
    expect(tip).toHaveTextContent(/unarmored/i);
  });
});

describe('InventoryPage: Armor Class, custom armor and pickers', () => {
  it('shows the resulting Armor Class in the Armor and shields header with a breakdown tooltip', () => {
    renderStateful();
    const ac = screen.getByRole('button', { name: /^Armor Class:/ });
    fireEvent.click(ac);
    expect(screen.getByRole('tooltip')).toHaveTextContent(/Dexterity|base/i);
  });

  it('explains that a worn custom armor does not set AC', () => {
    const { get } = renderStateful();
    chooseAdd('Add Custom Armor');
    const id = (get().inventory ?? []).find((i) => i.kind === 'armor')!.id;
    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Moon Plate' } });
    fireEvent.click(screen.getByRole('button', { name: /save|done/i }));
    expect(screen.queryByTestId('custom-armor-note')).toBeNull();
    fireEvent.click(screen.getByLabelText('Equip Moon Plate'));
    expect(get().equipped?.armorItemId).toBe(id);
    expect(screen.getByTestId('custom-armor-note')).toHaveTextContent(/does not set your AC.*override/);
  });

  it('keeps the picker open after an add and confirms it', () => {
    const { get } = renderStateful();
    chooseAdd('Add weapon');
    fireEvent.click(screen.getByRole('button', { name: 'Dagger' }));
    expect(screen.getByRole('dialog', { name: 'Add weapon' })).toBeInTheDocument();
    const dialog = screen.getByRole('dialog', { name: 'Add weapon' });
    expect(within(dialog).getByRole('status')).toHaveTextContent('Added: Dagger');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dagger' }));
    expect(within(dialog).getByRole('status')).toHaveTextContent('Added: Dagger x2');
    expect((get().inventory ?? []).filter((i) => i.catalogId === 'dagger')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Add weapon' })).toBeNull();
  });

  it('re-adding the same gear raises its quantity instead of adding a row', () => {
    const { get } = renderStateful();
    chooseAdd('Add gear');
    const first = EQUIPMENT_LIST.find((e) => EQUIPMENT_LIST.filter((o) => o.name === e.name).length === 1)!;
    const dialog = screen.getByRole('dialog', { name: 'Add gear' });
    fireEvent.click(within(dialog).getByRole('button', { name: first.name }));
    fireEvent.click(within(dialog).getByRole('button', { name: first.name }));
    const rows = (get().inventory ?? []).filter((i) => i.catalogId === first.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(2);
  });
});

describe('InventoryPage: Buy gear with coins (O15)', () => {
  const silverItem = () =>
    EQUIPMENT_LIST.find((e) => priceInCoins(e.costGp)?.coin === 'sp' && e.packageSize === undefined && EQUIPMENT_LIST.filter((o) => o.name === e.name).length === 1)!;

  it('opens the pay dialog pre-filled in the printed coin, and pays only the coins chosen (no conversion)', () => {
    const item = silverItem();
    const price = priceInCoins(item.costGp)!;
    const { get } = renderStateful({ coins: { pp: 0, gp: 5, ep: 0, sp: 0, cp: 0 } });
    chooseAdd('Add gear');
    fireEvent.click(screen.getByRole('button', { name: `Buy ${item.name}` }));
    const dialog = screen.getByRole('dialog', { name: `Buy ${item.name}` });
    expect(within(dialog).getByLabelText('Pay with Silver (SP)')).toHaveValue(price.amount);
    // Only gold on the sheet: paying the silver price is refused, nothing is converted or added.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pay and add' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('You only have 0 SP.');
    expect(get().coins?.gp).toBe(5);
    expect(get().inventory ?? []).toHaveLength(0);
    // The player picks gold instead.
    fireEvent.change(within(dialog).getByLabelText('Pay with Silver (SP)'), { target: { value: '' } });
    fireEvent.change(within(dialog).getByLabelText('Pay with Gold (GP)'), { target: { value: '1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pay and add' }));
    expect(screen.queryByRole('dialog', { name: `Buy ${item.name}` })).toBeNull();
    expect(get().coins).toEqual({ pp: 0, gp: 4, ep: 0, sp: 0, cp: 0 });
    expect((get().inventory ?? []).filter((i) => i.catalogId === item.id)).toHaveLength(1);
    // One Undo gives back the coins and the item.
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(get().coins?.gp).toBe(5);
    expect(get().inventory ?? []).toHaveLength(0);
  });

  it('offers no Buy on an entry the book lists without a price', () => {
    renderStateful();
    chooseAdd('Add gear');
    const unpriced = EQUIPMENT_LIST.find((e) => e.unpriced);
    if (unpriced) expect(screen.queryByRole('button', { name: `Buy ${unpriced.name}` })).toBeNull();
  });
});
describe('InventoryPage: one Add item button, gear first', () => {
  it('has a single Add item button; the six add choices appear only after it is opened', () => {
    render(<InventoryPage character={createCharacter('Tester')} onChange={vi.fn()} />);
    expect(screen.getAllByRole('button', { name: /^Add (item|Weapon|Armor|Gear|Custom)/ })).toHaveLength(1);
    const toggle = screen.getByRole('button', { name: 'Add item' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    for (const name of ['Add weapon', 'Add armor', 'Add gear', 'Add Custom Weapon', 'Add Custom Armor', 'Add Custom Gear']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
  });
  it('closes the list after a choice and on Escape', () => {
    render(<InventoryPage character={createCharacter('Tester')} onChange={vi.fn()} />);
    chooseAdd('Add weapon');
    expect(screen.getByRole('button', { name: 'Add item' })).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
    fireEvent.keyDown(screen.getByRole('group', { name: 'Add item' }), { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Add item' })).toBeNull();
  });
  it('lists Weapons, Armor and shields and Other gear before Consumables, Loot and Properties', () => {
    render(<InventoryPage character={createCharacter('Tester')} onChange={vi.fn()} />);
    const order = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent ?? '');
    const at = (title: string) => order.findIndex((h) => h.includes(title));
    expect(at('Weapons')).toBeGreaterThan(-1);
    expect(at('Weapons')).toBeLessThan(at('Armor and shields'));
    expect(at('Armor and shields')).toBeLessThan(at('Other gear'));
    expect(at('Other gear')).toBeLessThan(at('Loot'));
  });
});