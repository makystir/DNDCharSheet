import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LootCard } from '../LootCard';
import { InventoryPage } from '../InventoryPage';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import { RECENT_COIN_DELTAS_KEY } from '../../../hooks/useRecentCoinDeltas';

beforeEach(() => {
  localStorage.clear();
});

function renderLoot(overrides: Partial<Character> = {}, extra: { redeemRequest?: number | null; onRedeemHandled?: () => void } = {}) {
  let latest: Character = { ...createCharacter('Tester'), coins: { pp: 0, gp: 10, ep: 0, sp: 4, cp: 0 }, ...overrides };
  const onSearchGear = vi.fn();
  function Harness() {
    const [c, setC] = useState(latest);
    return (
      <LootCard
        character={c}
        onChange={(n) => {
          latest = n;
          setC(n);
        }}
        onSearchGear={onSearchGear}
        {...extra}
      />
    );
  }
  render(<Harness />);
  return { get: () => latest, onSearchGear };
}

const amount = () => screen.getByLabelText('Coin amount');

describe('LootCard: coins (UX report P16)', () => {
  it('gains coins of the chosen type', () => {
    const { get } = renderLoot();
    fireEvent.click(screen.getByRole('button', { name: 'Choose Silver (SP)' }));
    fireEvent.change(amount(), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gain' }));
    expect(get().coins).toMatchObject({ gp: 10, sp: 10 });
    expect(amount()).toHaveValue(null);
  });

  it('defaults to gold and spends', () => {
    const { get } = renderLoot();
    fireEvent.change(amount(), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Spend' }));
    expect(get().coins?.gp).toBe(7);
  });

  it('refuses a spend larger than the purse holds and changes nothing', () => {
    const { get } = renderLoot();
    fireEvent.change(amount(), { target: { value: '11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Spend' }));
    expect(screen.getByRole('alert')).toHaveTextContent('You only have 10 GP.');
    expect(get().coins?.gp).toBe(10);
  });

  it('asks for a whole number above 0', () => {
    renderLoot();
    fireEvent.click(screen.getByRole('button', { name: 'Gain' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a whole number above 0.');
  });

  it('remembers recent changes as one-tap chips that reapply, and keeps them on this device', () => {
    const { get } = renderLoot();
    fireEvent.change(amount(), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gain' }));
    const chip = screen.getByRole('button', { name: '+25 GP' });
    fireEvent.click(chip);
    expect(get().coins?.gp).toBe(60);
    expect(JSON.parse(localStorage.getItem(RECENT_COIN_DELTAS_KEY)!)).toHaveLength(1);
  });

  it('still takes several denominations typed at once', () => {
    const { get } = renderLoot();
    fireEvent.change(screen.getByLabelText('Currency adjustment'), { target: { value: '+2 GP -1 SP' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(get().coins).toMatchObject({ gp: 12, sp: 3 });
  });

  it('opens the gear search from the card header', () => {
    const { onSearchGear } = renderLoot();
    fireEvent.click(screen.getByRole('button', { name: 'Search gear' }));
    expect(onSearchGear).toHaveBeenCalledTimes(1);
  });

  it('ignores a corrupt recent list in storage', () => {
    localStorage.setItem(RECENT_COIN_DELTAS_KEY, '{"not":"a list"}');
    renderLoot();
    expect(screen.queryByRole('group', { name: 'Recent coin changes' })).toBeNull();
  });
});

describe('LootCard: the one Redeem code entry (UX report P10)', () => {
  it('is closed until asked, then opens and closes the box', () => {
    renderLoot();
    expect(screen.queryByLabelText('Paste a code from your DM')).toBeNull();
    const entry = screen.getByRole('button', { name: 'Redeem code' });
    expect(entry).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(entry);
    expect(screen.getByLabelText('Paste a code from your DM')).toBeInTheDocument();
    expect(entry).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByLabelText('Paste a code from your DM')).toBeNull();
  });

  it('opens when the shell asks (palette or Actions sheet) and says the request was taken', () => {
    const handled = vi.fn();
    renderLoot({}, { redeemRequest: 123, onRedeemHandled: handled });
    expect(screen.getByLabelText('Paste a code from your DM')).toBeInTheDocument();
    expect(handled).toHaveBeenCalled();
  });
});

describe('Inventory places the Loot card below the gear', () => {
  it('shows Loot, with the coin purse, after Weapons, Armor and Other Gear (gear first)', () => {
    render(<InventoryPage character={createCharacter('Tester')} onChange={() => {}} />);
    const loot = screen.getByRole('heading', { name: 'Loot' });
    const weapons = screen.getByRole('heading', { name: 'Weapons' });
    expect(weapons.compareDocumentPosition(loot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Other Gear' }).compareDocumentPosition(loot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Coin Purse')).toBeInTheDocument();
  });
});
