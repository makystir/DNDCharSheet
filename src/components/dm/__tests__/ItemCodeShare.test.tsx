import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { ResolvedMagicItem } from '../../../logic/magic-item-resolve';
import { ItemCodeShare } from '../ItemCodeShare';

const encode = vi.hoisted(() => vi.fn());
vi.mock('../../../logic/dm-item-codes', () => ({ encodeItemCode: encode }));

const item = { name: 'Ring of Mending' } as ResolvedMagicItem;

beforeEach(() => encode.mockReset());

describe('ItemCodeShare', () => {
  it('shows the code in a short box, not the full-height text area', async () => {
    encode.mockResolvedValue({ ok: true, code: 'abc123' });
    render(<ItemCodeShare item={item} onNotify={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Create item code' }));
    const box = await screen.findByLabelText('Item code for Ring of Mending');
    expect(box).toHaveValue('abc123');
    expect(box.className).toMatch(/textareaShort/);
  });
  it('shows an error in the shared error style', async () => {
    encode.mockResolvedValue({ ok: false, error: 'Too big to share.' });
    render(<ItemCodeShare item={item} onNotify={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Create item code' }));
    const alert = await waitFor(() => screen.getByRole('alert'));
    expect(alert).toHaveTextContent('Too big to share.');
    expect(alert.className).toMatch(/error/);
  });
});
