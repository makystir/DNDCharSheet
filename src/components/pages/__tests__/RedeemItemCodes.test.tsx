import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { InventoryPage } from '../InventoryPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';
import { resolveMagicItem } from '../../../logic/magic-item-resolve';
import { encodeItemCode } from '../../../logic/dm-item-codes';
import { encodeCustomItemCode } from '../../../logic/dm-custom-codes';
import { encodeHandoutCode } from '../../../logic/dm-handouts';

function renderInventory() {
  let latest: Character = { ...createCharacter('Tester'), inventory: [{ id: 'keep', kind: 'equipment', name: 'Rope', quantity: 1 }] };
  function Harness() {
    const [c, setC] = useState(latest);
    return (
      <InventoryPage
        character={c}
        onChange={(n) => {
          latest = n;
          setC(n);
        }}
      />
    );
  }
  render(<Harness />);
  // The box is one compact entry at the top of Inventory until it is opened.
  fireEvent.click(screen.getByRole('button', { name: 'Redeem code' }));
  return { get: () => latest };
}

describe('Redeeming item and handout codes from Inventory', () => {
  it('adds a checked item to the inventory', async () => {
    const enc = await encodeItemCode(resolveMagicItem('Handy Haversack'));
    if (!enc.ok) throw new Error(enc.error);
    const sheet = renderInventory();
    fireEvent.change(screen.getByLabelText('Paste a code from your DM'), { target: { value: enc.code } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await screen.findByTestId('item-preview');
    fireEvent.click(screen.getByRole('button', { name: 'Add to inventory' }));
    expect(sheet.get().inventory).toHaveLength(2);
    expect(sheet.get().inventory![1].name).toBe('Handy Haversack');
    expect(screen.getByText('Handy Haversack added to your inventory.')).toBeTruthy();
  });

  it('adds a custom item from a CITEM- code as custom gear with the text in its notes, and warns on a second paste', async () => {
    const enc = await encodeCustomItemCode({
      name: 'Lantern of Whispers',
      category: 'Wondrous Item',
      rarity: 'rare',
      requiresAttunement: true,
      attunementBy: 'a Bard',
      description: 'While lit, it hums.',
      charges: 3,
      recharge: '1d3 at dawn',
      weightLb: 2,
    });
    if (!enc.ok) throw new Error(enc.error);
    const sheet = renderInventory();
    const paste = () => {
      fireEvent.change(screen.getByLabelText('Paste a code from your DM'), { target: { value: enc.code } });
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    };
    paste();
    const pv = await screen.findByTestId('item-preview');
    expect(pv).toHaveTextContent('Wondrous Item, Rare. Requires attunement by a Bard.');
    expect(pv).toHaveTextContent('Charges: 3 (1d3 at dawn)');
    fireEvent.click(screen.getByRole('button', { name: 'Add to inventory' }));
    const added = sheet.get().inventory![1];
    expect(added).toMatchObject({ kind: 'equipment', name: 'Lantern of Whispers', quantity: 1, weightLb: 2 });
    expect(added.catalogId).toBeUndefined();
    expect(added.notes).toContain('While lit, it hums.');
    paste();
    await screen.findByTestId('item-preview');
    expect(screen.getByRole('note')).toHaveTextContent('already has this item');
    fireEvent.click(screen.getByRole('button', { name: 'Add another' }));
    expect(sheet.get().inventory).toHaveLength(3);
  });

  it('keeps a HAND- handout as a weightless item with the text in its notes when the player picks Add as item', async () => {
    const enc = await encodeHandoutCode({ title: 'Torn letter', text: 'Beware the mill.' });
    if (!enc.ok) throw new Error(enc.error);
    const sheet = renderInventory();
    fireEvent.change(screen.getByLabelText('Paste a code from your DM'), { target: { value: enc.code } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByTestId('item-preview')).toHaveTextContent('Beware the mill.');
    fireEvent.click(screen.getByRole('button', { name: 'Add as item' }));
    expect(sheet.get().inventory![1]).toMatchObject({ kind: 'equipment', name: 'Torn letter', weightLb: 0 });
    expect(sheet.get().inventory![1].notes).toContain('Beware the mill.');
  });

  it('lands a HAND- handout in the Notes by default (A7)', async () => {
    const enc = await encodeHandoutCode({ title: 'Torn letter', text: 'Beware the mill.' });
    if (!enc.ok) throw new Error(enc.error);
    const sheet = renderInventory();
    const before = sheet.get().inventory?.length ?? 0;
    fireEvent.change(screen.getByLabelText('Paste a code from your DM'), { target: { value: enc.code } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add to Notes' }));
    expect(sheet.get().playerNotes).toHaveLength(1);
    expect(sheet.get().playerNotes![0].text).toBe('Torn letter\n\nBeware the mill.');
    expect(sheet.get().inventory?.length ?? 0).toBe(before);
    expect(screen.getByText('Torn letter added to your Notes.')).toBeTruthy();
  });
  it('names every prefix when the text is not a DM code', async () => {
    renderInventory();
    fireEvent.change(screen.getByLabelText('Paste a code from your DM'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('ITEM-, CITEM-, HAND-, AWARD-, COIN- or GEAR-');
  });

  it('still reads an old ITEM- code after the custom codes were added (unchanged path)', async () => {
    const enc = await encodeItemCode(resolveMagicItem('Handy Haversack'));
    if (!enc.ok) throw new Error(enc.error);
    expect(enc.code.startsWith('ITEM-')).toBe(true);
    renderInventory();
    fireEvent.change(screen.getByLabelText('Paste a code from your DM'), { target: { value: enc.code } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByTestId('item-preview')).toHaveTextContent('Handy Haversack');
  });

  it('shows an error for a corrupt code and leaves the inventory unchanged', async () => {
    const sheet = renderInventory();
    fireEvent.change(screen.getByLabelText('Paste a code from your DM'), { target: { value: 'ITEM-@@@@' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.queryByTestId('item-preview')).toBeNull();
    expect(sheet.get().inventory).toHaveLength(1);
  });
});
