import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ShareLinkPanel } from '../ShareLinkPanel';
import { createCharacter } from '../../../storage/character-store';
import { decodeSharePayload } from '../../../logic/share-codec';
import { validateSharedPayload } from '../../../logic/share-validate';
import { parseTableCardPayload } from '../../../logic/table-card';
import { parseViewRoute } from '../../../logic/view-route';

const character = { ...createCharacter('Aric'), level: 3 };

function stubNavigator(parts: Record<string, unknown>) {
  for (const key of ['share', 'canShare', 'clipboard']) {
    Object.defineProperty(navigator, key, { value: parts[key], configurable: true, writable: true });
  }
}

afterEach(() => {
  stubNavigator({});
  vi.unstubAllGlobals();
});

function domError(name: string): Error {
  const e = new Error(name);
  e.name = name;
  return e;
}

describe('ShareLinkPanel: Copy link for my DM and Send to my DM', () => {
  it('has the Copy and Send buttons, no Share sheet button, no short card option and no Copy as text', () => {
    stubNavigator({ share: vi.fn(), canShare: () => true, clipboard: { writeText: vi.fn() } });
    render(<ShareLinkPanel character={character} />);
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Copy link for my DM' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /Short card/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy as text' })).toBeNull();
  });

  it('copies a FULL sheet link (the whole character, with the snapshot date) and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ clipboard: { writeText } });
    vi.stubGlobal('ClipboardItem', undefined);
    render(<ShareLinkPanel character={character} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy link for my DM' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Link copied.'));
    expect(writeText).toHaveBeenCalledTimes(1);
    const href = String(writeText.mock.calls[0][0]);
    expect(href).toContain('#view/');
    const decoded = await decodeSharePayload(parseViewRoute(href.slice(href.indexOf('#')))!);
    if (!decoded.ok) throw new Error('decode failed');
    // A full sheet, not a table card.
    expect(parseTableCardPayload(decoded.json)).toBeUndefined();
    const valid = validateSharedPayload(decoded.json);
    expect(valid.ok && valid.character.name).toBe('Aric');
    expect(valid.ok && valid.character.level).toBe(3);
    expect(screen.getByText(/Snapshot taken/)).toBeInTheDocument();
  });

  it('shows the link to copy by hand when every copy route is refused', async () => {
    stubNavigator({ clipboard: { writeText: vi.fn().mockRejectedValue(domError('NotAllowedError')) } });
    vi.stubGlobal('ClipboardItem', undefined);
    document.execCommand = vi.fn().mockReturnValue(false);
    render(<ShareLinkPanel character={character} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy link for my DM' }));
    const field = await screen.findByLabelText('Link for my DM');
    expect((field as HTMLInputElement).value).toContain('#view/');
    expect(screen.getByRole('alert')).toHaveTextContent(/would not copy the link automatically/);
  });

  it('a second tap for the same character reuses the built link', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ clipboard: { writeText } });
    vi.stubGlobal('ClipboardItem', undefined);
    render(<ShareLinkPanel character={character} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy link for my DM' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copy link for my DM' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Copy link for my DM' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    expect(writeText.mock.calls[1][0]).toBe(writeText.mock.calls[0][0]);
  });
});describe('ShareLinkPanel and player notes (UX report P27)', () => {
  // Deterministic text that gzip cannot shrink, so a few notes make a long link.
  function noise(length: number, seed: number): string {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let s = seed;
    let out = '';
    for (let i = 0; i < length; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      out += chars[s % chars.length];
    }
    return out;
  }
  const smallNotes = { ...character, playerNotes: [{ id: 'n', text: 'Hilda runs the inn', at: 5 }] };
  const bigNotes = { ...character, playerNotes: Array.from({ length: 6 }, (_, i) => ({ id: `n${i}`, text: noise(2000, i + 1), at: i })) };

  it('offers the notes choice only when there are notes', () => {
    stubNavigator({ clipboard: { writeText: vi.fn() } });
    const { unmount } = render(<ShareLinkPanel character={character} />);
    expect(screen.queryByLabelText(/Include my notes/)).toBeNull();
    unmount();
    render(<ShareLinkPanel character={smallNotes} />);
    expect(screen.getByLabelText('Include my notes (1)')).toBeChecked();
  });

  it('says so when notes are left out, and the copied link then has no notes', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ clipboard: { writeText } });
    vi.stubGlobal('ClipboardItem', undefined);
    render(<ShareLinkPanel character={smallNotes} />);
    fireEvent.click(screen.getByLabelText(/Include my notes/));
    expect(screen.getByText(/notes are left out of this link/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy link for my DM' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const without = String(writeText.mock.calls[0][0]);
    fireEvent.click(screen.getByLabelText(/Include my notes/));
    fireEvent.click(screen.getByRole('button', { name: 'Copy link for my DM' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    expect(String(writeText.mock.calls[1][0]).length).toBeGreaterThan(without.length);
  });

  it('tells the player when their notes push the link over the limit, with the numbers, and does not drop them', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ clipboard: { writeText } });
    vi.stubGlobal('ClipboardItem', undefined);
    render(<ShareLinkPanel character={bigNotes} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy link for my DM' }));
    const alert = await screen.findByRole('alert', undefined, { timeout: 10000 });
    expect(alert).toHaveTextContent(/Your notes make this link [\d,]+ characters long/);
    expect(alert).toHaveTextContent('8,000');
    expect(alert).toHaveTextContent('16,000');
    expect(alert).toHaveTextContent('Include my notes');
    // The link was copied with the notes in it: nothing was dropped silently.
    expect(String(writeText.mock.calls[0][0]).length).toBeGreaterThanOrEqual(8000);
    expect(screen.getByLabelText(/Include my notes/)).toBeChecked();
  });
});

describe('ShareLinkPanel: remembered DM label and Send to my DM (A4)', () => {
  it('remembers the label and the send date, and shows them next time', async () => {
    localStorage.clear();
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ clipboard: { writeText } });
    vi.stubGlobal('ClipboardItem', undefined);
    const { unmount } = render(<ShareLinkPanel character={character} />);
    fireEvent.change(screen.getByLabelText(/My DM or campaign/), { target: { value: 'Saturday group' } });
    fireEvent.click(screen.getByRole('button', { name: 'Copy link for my DM' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Link copied.'));
    unmount();
    render(<ShareLinkPanel character={character} />);
    expect(screen.getByLabelText(/My DM or campaign/)).toHaveValue('Saturday group');
    expect(screen.getByText(/Last sent to Saturday group/)).toBeInTheDocument();
  });
  it('Send to my DM opens the share sheet with the link and remembers the send', async () => {
    localStorage.clear();
    const share = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ share, clipboard: { writeText: vi.fn() } });
    render(<ShareLinkPanel character={character} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send to my DM' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Link shared.'));
    expect(String(share.mock.calls[0][0].url)).toContain('#view/');
    expect(screen.getByText(/Last sent/)).toBeInTheDocument();
  });
  it('a closed share sheet sends nothing and records nothing', async () => {
    localStorage.clear();
    const share = vi.fn().mockRejectedValue(domError('AbortError'));
    stubNavigator({ share, clipboard: { writeText: vi.fn() } });
    render(<ShareLinkPanel character={character} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send to my DM' }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send to my DM' })).not.toBeDisabled());
    expect(screen.queryByText(/Last sent/)).toBeNull();
  });
  it('without a share sheet, Send to my DM copies the link', async () => {
    localStorage.clear();
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ clipboard: { writeText } });
    vi.stubGlobal('ClipboardItem', undefined);
    render(<ShareLinkPanel character={character} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send to my DM' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Link copied.'));
    expect(writeText).toHaveBeenCalledTimes(1);
  });
});