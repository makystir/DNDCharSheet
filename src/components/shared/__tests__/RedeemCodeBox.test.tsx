import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RedeemCodeBox } from '../RedeemCodeBox';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import { encodeItemCode } from '../../../logic/dm-item-codes';
import { encodeAward } from '../../../logic/dm-awards';
import { encodeHandoutCode } from '../../../logic/dm-handouts';
import { resolveMagicItem } from '../../../logic/magic-item-resolve';

const LABEL = 'Paste a code from your DM';

afterEach(() => {
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
});

async function itemCode(): Promise<string> {
  const enc = await encodeItemCode(resolveMagicItem('Handy Haversack'));
  if (!enc.ok) throw new Error(enc.error);
  return enc.code;
}

function setup(character: Character = createCharacter('Tester')) {
  const onChange = vi.fn();
  render(<RedeemCodeBox character={character} onChange={onChange} now={() => 1000} />);
  return { onChange, box: screen.getByLabelText(LABEL) };
}

function stubClipboard(readText: () => Promise<string>) {
  Object.defineProperty(navigator, 'clipboard', { value: { readText }, configurable: true });
}

describe('RedeemCodeBox: one box for every DM code (UX report P10)', () => {
  it('checks a code as soon as it is pasted, with no Check press', async () => {
    const { box } = setup();
    const code = await itemCode();
    fireEvent.paste(box, { clipboardData: { getData: () => code } });
    fireEvent.change(box, { target: { value: code } });
    expect(await screen.findByTestId('item-preview')).toHaveTextContent('Handy Haversack');
  });

  it('does not check while the text is only being typed', async () => {
    const { box } = setup();
    fireEvent.change(box, { target: { value: await itemCode() } });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('item-preview')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByTestId('item-preview')).toBeInTheDocument();
  });

  it('adds a previewed item to the inventory once', async () => {
    const { box, onChange } = setup();
    const code = await itemCode();
    fireEvent.paste(box);
    fireEvent.change(box, { target: { value: code } });
    fireEvent.click(await screen.findByRole('button', { name: 'Add to inventory' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].inventory).toHaveLength(1);
    expect(onChange.mock.calls[0][0].inventory[0].name).toBe('Handy Haversack');
    expect(screen.getByText('Handy Haversack added to your inventory.')).toBeInTheDocument();
    expect(box).toHaveValue('');
  });

  it('previews a handout and an award in the same box', async () => {
    const hand = await encodeHandoutCode({ title: 'Torn letter', text: 'Beware the mill.' });
    if (!hand.ok) throw new Error(hand.error);
    const award = await encodeAward({ kind: 'xp', amount: 100, id: 'abcdef123456', label: 'Crypt' });
    if (!award.ok) throw new Error(award.error);
    const { box } = setup();
    fireEvent.change(box, { target: { value: hand.code } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByTestId('item-preview')).toHaveTextContent('Beware the mill.');
    fireEvent.change(box, { target: { value: award.code } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByTestId('award-preview')).toHaveTextContent('Crypt');
    expect(screen.queryByTestId('item-preview')).toBeNull();
  });

  it('names every prefix for text that is not a DM code', async () => {
    const { box } = setup();
    fireEvent.change(box, { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('ITEM-, CITEM-, HAND-, AWARD-, COIN- or GEAR-');
  });

  it('drops the preview when the text is edited, so Add never uses a stale code', async () => {
    const { box } = setup();
    fireEvent.paste(box);
    fireEvent.change(box, { target: { value: await itemCode() } });
    await screen.findByTestId('item-preview');
    fireEvent.change(box, { target: { value: 'ITEM-' } });
    expect(screen.queryByTestId('item-preview')).toBeNull();
  });
});

describe('RedeemCodeBox: Paste button', () => {
  it('is not shown when the browser cannot read the clipboard', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Paste' })).toBeNull();
  });

  it('reads the clipboard and checks the code', async () => {
    const code = await itemCode();
    stubClipboard(() => Promise.resolve(code));
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Paste' }));
    expect(await screen.findByTestId('item-preview')).toHaveTextContent('Handy Haversack');
    expect(screen.getByLabelText(LABEL)).toHaveValue(code);
  });

  it('explains how to paste by hand when the browser refuses (for example Safari declining the prompt)', async () => {
    stubClipboard(() => Promise.reject(new DOMException('denied', 'NotAllowedError')));
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Paste' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Press and hold in the box and choose Paste/));
  });

  it('says so when the clipboard is empty', async () => {
    stubClipboard(() => Promise.resolve('  '));
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Paste' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/clipboard is empty/));
  });
});
