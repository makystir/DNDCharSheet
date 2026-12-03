import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ShareLinkPanel } from '../ShareLinkPanel';
import { createCharacter } from '../../../storage/character-store';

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

describe('ShareLinkPanel (UX report P21)', () => {
  it('has no Share button when the browser has no share sheet, only Copy', () => {
    stubNavigator({ clipboard: { writeText: vi.fn() } });
    render(<ShareLinkPanel character={character} />);
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy read-only link' })).toBeInTheDocument();
  });

  it('copies a link that carries the snapshot date, and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ clipboard: { writeText } });
    vi.stubGlobal('ClipboardItem', undefined);
    render(<ShareLinkPanel character={character} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy read-only link' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Read-only link copied.'));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(String(writeText.mock.calls[0][0])).toContain('#view/');
    expect(screen.getByText(/Snapshot taken/)).toBeInTheDocument();
  });

  it('Short card copies a card link, and Copy as text copies plain lines (FEAT-010)', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ clipboard: { writeText } });
    vi.stubGlobal('ClipboardItem', undefined);
    render(<ShareLinkPanel character={character} />);
    fireEvent.click(screen.getByRole('checkbox', { name: /Short card/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy short card link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(String(writeText.mock.calls[0][0])).toContain('#view/');
    fireEvent.click(screen.getByRole('button', { name: 'Copy as text' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    const lines = String(writeText.mock.calls[1][0]).split('\n');
    expect(lines[0]).toBe('Aric');
    expect(lines).toContain('Proficiency bonus: +2');
  });
  it('shows the link to copy by hand when every copy route is refused', async () => {
    stubNavigator({ clipboard: { writeText: vi.fn().mockRejectedValue(domError('NotAllowedError')) } });
    vi.stubGlobal('ClipboardItem', undefined);
    document.execCommand = vi.fn().mockReturnValue(false);
    render(<ShareLinkPanel character={character} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy read-only link' }));
    const field = await screen.findByLabelText('Read-only share link');
    expect((field as HTMLInputElement).value).toContain('#view/');
    expect(screen.getByRole('alert')).toHaveTextContent(/would not copy the link automatically/);
  });

  it('opens the share sheet with the link when Web Share is available', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ share, clipboard: {} });
    render(<ShareLinkPanel character={character} />);
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0][0].url).toContain('#view/');
    expect(share.mock.calls[0][0].title).toContain('Aric');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Shared.'));
  });

  it('keeps the built link and asks for one more tap when the browser says the tap is no longer active (Safari), then shares at once', async () => {
    const share = vi.fn().mockRejectedValueOnce(domError('NotAllowedError')).mockResolvedValue(undefined);
    stubNavigator({ share, clipboard: {} });
    render(<ShareLinkPanel character={character} />);
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Tap Share once more'));
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Shared.'));
    expect(share).toHaveBeenCalledTimes(2);
    // Same link both times: the second tap did not rebuild it.
    expect(share.mock.calls[1][0].url).toBe(share.mock.calls[0][0].url);
  });

  it('says nothing when the person closes the share sheet', async () => {
    const share = vi.fn().mockRejectedValue(domError('AbortError'));
    stubNavigator({ share, clipboard: {} });
    render(<ShareLinkPanel character={character} />);
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Share' })).toBeEnabled());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
describe('ShareLinkPanel and player notes (UX report P27)', () => {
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
    expect(screen.getByLabelText('Include my notes in the link (1)')).toBeChecked();
  });

  it('says so when notes are left out, and the copied link then has no notes', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ clipboard: { writeText } });
    vi.stubGlobal('ClipboardItem', undefined);
    render(<ShareLinkPanel character={smallNotes} />);
    fireEvent.click(screen.getByLabelText(/Include my notes/));
    expect(screen.getByText(/notes are left out of this link/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy read-only link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const without = String(writeText.mock.calls[0][0]);
    fireEvent.click(screen.getByLabelText(/Include my notes/));
    fireEvent.click(screen.getByRole('button', { name: 'Copy read-only link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    expect(String(writeText.mock.calls[1][0]).length).toBeGreaterThan(without.length);
  });

  it('tells the player when their notes push the link over the limit, with the numbers, and does not drop them', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ clipboard: { writeText } });
    vi.stubGlobal('ClipboardItem', undefined);
    render(<ShareLinkPanel character={bigNotes} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy read-only link' }));
    const alert = await screen.findByRole('alert', undefined, { timeout: 10000 });
    expect(alert).toHaveTextContent(/Your notes make this link [\d,]+ characters long/);
    expect(alert).toHaveTextContent('8,000');
    expect(alert).toHaveTextContent('16,000');
    expect(alert).toHaveTextContent('Include my notes in the link');
    // The link was copied with the notes in it: nothing was dropped silently.
    expect(String(writeText.mock.calls[0][0]).length).toBeGreaterThanOrEqual(8000);
    expect(screen.getByLabelText(/Include my notes/)).toBeChecked();
  });
});