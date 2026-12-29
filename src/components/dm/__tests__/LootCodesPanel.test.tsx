import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LootCodesPanel } from '../LootCodesPanel';
import { decodeCoinCode, decodeGearCode } from '../../../logic/dm-loot-codes';
describe('LootCodesPanel', () => {
  it('makes a coin code the player app can read', async () => {
    render(<LootCodesPanel onNotify={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Create coin code' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Gold (GP)'), { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create coin code' }));
    const box = await screen.findByRole('textbox', { name: 'Coin code' });
    const d = await decodeCoinCode((box as HTMLTextAreaElement).value);
    expect(d.ok && d.coin.coins.gp).toBe(40);
  });
  it('makes a gear code from a catalog search and a custom item', async () => {
    render(<LootCodesPanel onNotify={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Search the gear catalog'), { target: { value: 'longsword' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Add Longsword' }));
    fireEvent.change(screen.getByLabelText('Custom item name'), { target: { value: 'Family signet' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add custom item' }));
    fireEvent.change(screen.getByLabelText('Quantity of Longsword'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create gear code' }));
    const box = await screen.findByRole('textbox', { name: 'Gear code' });
    const d = await decodeGearCode((box as HTMLTextAreaElement).value);
    expect(d.ok && d.gear.lines).toEqual([
      { kind: 'weapon', catalogId: 'longsword', quantity: 2 },
      { kind: 'custom', name: 'Family signet', weightLb: 0, quantity: 1 },
    ]);
  });
});
