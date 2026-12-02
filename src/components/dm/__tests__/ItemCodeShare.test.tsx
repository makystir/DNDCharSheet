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

  it('copies the code to the clipboard in the same click that creates it', async () => {
    encode.mockResolvedValue({ ok: true, code: 'abc123' });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const onNotify = vi.fn();
    render(<ItemCodeShare item={item} onNotify={onNotify} />);
    fireEvent.click(screen.getByRole('button', { name: 'Create item code' }));
    await screen.findByLabelText('Item code for Ring of Mending');
    expect(writeText).toHaveBeenCalledWith('abc123');
    expect(onNotify).toHaveBeenCalledWith('Code created and copied');
  });

  it('keeps the code box and Copy code when the clipboard is refused', async () => {
    encode.mockResolvedValue({ ok: true, code: 'abc123' });
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } });
    const onNotify = vi.fn();
    render(<ItemCodeShare item={item} onNotify={onNotify} />);
    fireEvent.click(screen.getByRole('button', { name: 'Create item code' }));
    expect(await screen.findByLabelText('Item code for Ring of Mending')).toHaveValue('abc123');
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument();
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith('Code created. Use Copy code to copy it.'));
  });
});