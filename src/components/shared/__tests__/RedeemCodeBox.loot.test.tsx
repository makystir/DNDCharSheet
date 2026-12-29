import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { RedeemCodeBox } from '../RedeemCodeBox';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import { encodeCoinCode, encodeGearCode } from '../../../logic/dm-loot-codes';
import { encodeHandoutCode } from '../../../logic/dm-handouts';
import { MAX_PLAYER_NOTES } from '../../../logic/player-notes';
const LABEL = 'Paste a code from your DM';
function setup(start: Character = createCharacter('Tester')) {
  const latest = { current: start };
  const onCoinsGained = vi.fn();
  function Host() {
    const [c, setC] = useState(start);
    latest.current = c;
    return <RedeemCodeBox character={c} onChange={setC} now={() => 1000} onCoinsGained={onCoinsGained} />;
  }
  render(<Host />);
  return { get: () => latest.current, box: screen.getByLabelText(LABEL), onCoinsGained };
}
async function check(box: HTMLElement, code: string) {
  fireEvent.change(box, { target: { value: code } });
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
}
describe('RedeemCodeBox: coin codes', () => {
  it('previews the purse total with its parts, adds the coins once, and refuses a repeat', async () => {
    const enc = await encodeCoinCode({ id: 'coinid000001', label: 'Crypt', coins: { pp: 0, gp: 25, ep: 0, sp: 0, cp: 0 } });
    if (!enc.ok) throw new Error(enc.error);
    const { get, box, onCoinsGained } = setup({ ...createCharacter('A'), coins: { pp: 0, gp: 10, ep: 0, sp: 0, cp: 0 } });
    await check(box, enc.code);
    const preview = await screen.findByTestId('coin-preview');
    expect(preview).toHaveTextContent('Crypt');
    expect(preview).toHaveTextContent('35 GP');
    fireEvent.click(screen.getByRole('button', { name: 'Add to purse' }));
    expect(get().coins?.gp).toBe(35);
    expect(onCoinsGained).toHaveBeenCalledWith({ pp: 0, gp: 25, ep: 0, sp: 0, cp: 0 });
    expect(screen.getByText('25 GP added to your purse.')).toBeInTheDocument();
    await check(box, enc.code);
    expect(await screen.findByRole('button', { name: 'Add to purse' })).toBeDisabled();
    expect(get().coins?.gp).toBe(35);
  });
});
describe('RedeemCodeBox: gear codes', () => {
  it('previews the items and adds catalog and custom gear', async () => {
    const enc = await encodeGearCode({
      id: 'gearid000001',
      label: '',
      lines: [
        { kind: 'weapon', catalogId: 'longsword', quantity: 1 },
        { kind: 'custom', name: 'Family signet', weightLb: 0, quantity: 1 },
      ],
    });
    if (!enc.ok) throw new Error(enc.error);
    const { get, box } = setup();
    await check(box, enc.code);
    const preview = await screen.findByTestId('gear-preview');
    expect(preview).toHaveTextContent('Longsword');
    expect(preview).toHaveTextContent('Family signet');
    fireEvent.click(screen.getByRole('button', { name: 'Add to inventory' }));
    const inv = get().inventory ?? [];
    expect(inv.map((i) => i.catalogId ?? i.name)).toEqual(['longsword', 'Family signet']);
  });
});
describe('RedeemCodeBox: handouts land in Notes (A7)', () => {
  it('offers Add to Notes first and keeps Add as item', async () => {
    const enc = await encodeHandoutCode({ title: 'Rumour', text: 'The mill is haunted.' });
    if (!enc.ok) throw new Error(enc.error);
    const { get, box } = setup();
    await check(box, enc.code);
    await screen.findByTestId('item-preview');
    expect(screen.getByRole('button', { name: 'Add as item' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add to Notes' }));
    expect(get().playerNotes?.[0]).toMatchObject({ text: 'Rumour\n\nThe mill is haunted.', at: 1000 });
    expect(get().inventory ?? []).toHaveLength(0);
  });
  it('disables Add to Notes when the notes are full and says why', async () => {
    const enc = await encodeHandoutCode({ title: 'Rumour', text: 'x' });
    if (!enc.ok) throw new Error(enc.error);
    const notes = Array.from({ length: MAX_PLAYER_NOTES }, (_, i) => ({ id: `n${i}`, text: 't', at: 0 }));
    const { box } = setup({ ...createCharacter('A'), playerNotes: notes });
    await check(box, enc.code);
    expect(await screen.findByRole('button', { name: 'Add to Notes' })).toBeDisabled();
    expect(screen.getByText(/Your Notes are full/)).toBeInTheDocument();
  });
  it('disables Add to Notes for a handout longer than a note and says why', async () => {
    const enc = await encodeHandoutCode({ title: 'Long', text: 'word '.repeat(450) });
    if (!enc.ok) throw new Error(enc.error);
    const { box } = setup();
    await check(box, enc.code);
    expect(await screen.findByRole('button', { name: 'Add to Notes' })).toBeDisabled();
    expect(screen.getByText(/longer than a note can hold/)).toBeInTheDocument();
  });
});
