import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { Character } from '../../../types/character';
import { BLANK_CHARACTER, CURRENT_VERSION } from '../../../types/character';
import { encodeSharePayload } from '../../../logic/share-codec';
import { buildTableCard } from '../../../logic/table-card';
import { SharedCharacterViewer } from '../SharedCharacterViewer';

/**
 * SharedCharacterViewer (Stage B5): renders a valid shared character read-only,
 * shows the "invalid share link" state for a bad/garbage payload, and performs
 * NO store/manager writes. The decoded payload is UNTRUSTED.
 */
function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    ...structuredClone(BLANK_CHARACTER),
    _v: CURRENT_VERSION,
    id: 'orig',
    name: 'Aric the Bold',
    level: 5,
    abilities: { str: 16, dex: 14, con: 15, int: 10, wis: 12, cha: 8 },
    ...overrides,
  };
}

async function encode(character: Character): Promise<string> {
  return encodeSharePayload(JSON.stringify(character));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SharedCharacterViewer — valid character', () => {
  it('renders the identity and derived stats read-only', async () => {
    const encoded = await encode(makeCharacter());
    render(<SharedCharacterViewer encoded={encoded} />);

    expect(await screen.findByText('Aric the Bold')).toBeInTheDocument();
    expect(screen.getByText('Core Stats')).toBeInTheDocument();
    expect(screen.getByText('Ability Scores')).toBeInTheDocument();
    expect(screen.getByText('Skills')).toBeInTheDocument();
    // Read-only banner is present.
    expect(screen.getByText(/Read-only shared view/)).toBeInTheDocument();
  });

  it('shows a breakdown tooltip trigger for a calculated total (Proficiency Bonus)', async () => {
    const encoded = await encode(makeCharacter());
    render(<SharedCharacterViewer encoded={encoded} />);
    // CalculatedValue renders a button whose aria-label carries the breakdown.
    expect(await screen.findByRole('button', { name: /Proficiency Bonus:/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Armor Class:/ })).toBeInTheDocument();
  });

  it('mounts no editable fields (no input/textarea/select)', async () => {
    const encoded = await encode(makeCharacter());
    const { container } = render(<SharedCharacterViewer encoded={encoded} />);
    await screen.findByText('Aric the Bold');
    expect(container.querySelectorAll('input, textarea, select')).toHaveLength(0);
  });
});

describe('SharedCharacterViewer — old short card link (no longer made, still opens)', () => {
  it('renders the compact card with a breakdown tooltip on its numbers', async () => {
    const encoded = await encodeSharePayload(JSON.stringify({ tableCard: buildTableCard(makeCharacter()), sharedAt: '2026-03-04T05:06:07.000Z' }));
    render(<SharedCharacterViewer encoded={encoded} />);
    expect(await screen.findByTestId('table-card')).toBeInTheDocument();
    expect(screen.getByText('Aric the Bold')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy as text' })).toBeInTheDocument();
    expect(screen.getByText('Passive Insight')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^AC:/ })).toBeInTheDocument();
    expect(screen.queryByText('Ability Scores')).not.toBeInTheDocument();
  });
});

describe('SharedCharacterViewer — invalid payloads', () => {
  it('shows the invalid-link state for non-base64url garbage without throwing', async () => {
    render(<SharedCharacterViewer encoded="!!!not-base64url!!!" />);
    expect(await screen.findByText('Can’t open this shared character')).toBeInTheDocument();
    expect(screen.getByText(/incomplete or corrupted/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back to my characters' })).toBeInTheDocument();
  });

  it('shows the invalid-link state for a well-formed but wrong-shape payload', async () => {
    const encoded = await encodeSharePayload(JSON.stringify({ not: 'a character' }));
    render(<SharedCharacterViewer encoded={encoded} />);
    expect(await screen.findByText('Can’t open this shared character')).toBeInTheDocument();
  });

  it('shows the invalid-link state for a newer-than-current version', async () => {
    const future = { ...makeCharacter(), _v: CURRENT_VERSION + 99 } as Character;
    const encoded = await encode(future);
    render(<SharedCharacterViewer encoded={encoded} />);
    expect(await screen.findByText('Can’t open this shared character')).toBeInTheDocument();
  });
});

describe('SharedCharacterViewer — read-only guarantee', () => {
  it('performs no localStorage writes on render of a valid character', async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    const encoded = await encode(makeCharacter());
    render(<SharedCharacterViewer encoded={encoded} />);
    await screen.findByText('Aric the Bold');
    expect(setItemSpy).not.toHaveBeenCalled();
  });
});

describe('SharedCharacterViewer: snapshot date (UX report P21)', () => {
  it('says when the snapshot was taken', async () => {
    const encoded = await encodeSharePayload(JSON.stringify({ ...makeCharacter(), sharedAt: '2026-03-04T05:06:07.000Z' }));
    render(<SharedCharacterViewer encoded={encoded} />);
    const note = await screen.findByTestId('snapshot-note');
    expect(note).toHaveTextContent(/Snapshot of .*2026/);
    expect(note).toHaveTextContent('does not update');
  });
  it('says the date was not recorded for a link made before the date existed', async () => {
    render(<SharedCharacterViewer encoded={await encode(makeCharacter())} />);
    expect(await screen.findByTestId('snapshot-note')).toHaveTextContent('did not record the date');
  });
});
describe('SharedCharacterViewer player notes (UX report P27)', () => {
  it('shows a collapsed Player notes section when the link carries notes', async () => {
    const encoded = await encode(makeCharacter({ playerNotes: [{ id: 'n', text: 'Hilda runs the inn', at: 5 }] }));
    render(<SharedCharacterViewer encoded={encoded} />);
    const section = await screen.findByTestId('viewer-notes');
    expect(section.tagName).toBe('DETAILS');
    expect(section).not.toHaveAttribute('open');
    expect(section).toHaveTextContent('Player notes (1)');
    expect(section).toHaveTextContent('Hilda runs the inn');
  });

  it('shows no notes section for an older link without notes', async () => {
    const encoded = await encode(makeCharacter());
    render(<SharedCharacterViewer encoded={encoded} />);
    await screen.findByText('Aric the Bold');
    expect(screen.queryByTestId('viewer-notes')).toBeNull();
  });
});

describe('SharedCharacterViewer: removed Move to another device (old transfer links)', () => {
  it('opens an old transfer link as an ordinary read-only sheet with nothing to add to the device', async () => {
    const encoded = await encodeSharePayload(JSON.stringify({ ...makeCharacter(), transfer: true, sharedAt: '2026-03-04T05:06:07.000Z' }));
    render(<SharedCharacterViewer encoded={encoded} />);
    expect(await screen.findByText('Aric the Bold')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add this character to this device/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Back to my characters' })).toBeInTheDocument();
  });
});

describe('SharedCharacterViewer: table card at the top of a full sheet', () => {
  it('shows the compact card with every table field and a breakdown tooltip on the numbers', async () => {
    render(<SharedCharacterViewer encoded={await encode(makeCharacter())} />);
    const card = await screen.findByTestId('table-card');
    for (const label of ['AC', 'HP max', 'Speed', 'Passive Perception', 'Passive Insight', 'Passive Investigation', 'Languages', 'Darkvision', 'Proficiency bonus', 'Size']) {
      expect(within(card).getByText(label)).toBeInTheDocument();
    }
    expect(within(card).getByRole('button', { name: /^AC:/ })).toBeInTheDocument();
    expect(screen.getByText('Ability Scores')).toBeInTheDocument();
  });

  it('Copy as text copies the name, subtitle and one line per field', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true, writable: true });
    vi.stubGlobal('ClipboardItem', undefined);
    render(<SharedCharacterViewer encoded={await encode(makeCharacter())} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Copy as text' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const lines = String(writeText.mock.calls[0][0]).split('\n');
    expect(lines[0]).toBe('Aric the Bold');
    expect(lines).toContain('Proficiency bonus: +3');
    expect(await screen.findByText('Table card copied as text.')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});