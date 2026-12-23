import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { HelpDialog } from '../HelpDialog';
import { ActionSheet } from '../ActionSheet';
import { WelcomeScreen } from '../../creation/WelcomeScreen';
import { createCharacter } from '../../../storage/character-store';
import { HELP_GLOSSARY, HELP_TOPICS, USER_GUIDE_URL } from '../../../logic/help-topics';
import { DM_WELCOME_DISMISSED_KEY, SHEET_READY_DISMISSED_KEY } from '../../../logic/orientation';
import { getHelpContent } from '../../../logic/help-content';
import { buildSearchIndex } from '../../command-palette/searchIndex';
beforeEach(() => localStorage.clear());
describe('HelpDialog (Start here)', () => {
  it('shows the five topics, the glossary and the guide link', () => {
    render(<HelpDialog onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'Start here' });
    expect(HELP_TOPICS.map((t) => t.title)).toEqual([
      'Your sheet at a glance',
      'Playing a turn',
      'Levelling up',
      'Back up and share',
      'Using the To do list',
    ]);
    for (const topic of HELP_TOPICS) expect(within(dialog).getByText(topic.title)).toBeTruthy();
    expect(within(dialog).getByRole('heading', { name: 'Words used in the app' })).toBeTruthy();
    for (const entry of HELP_GLOSSARY) expect(within(dialog).getByText(entry.term)).toBeTruthy();
    const link = within(dialog).getByRole('link', { name: 'Open the full user guide' });
    expect(link.getAttribute('href')).toBe(USER_GUIDE_URL);
    expect(link.getAttribute('rel')).toContain('noopener');
  });
  it('never uses the old names for pages', () => {
    const all = [...HELP_TOPICS.flatMap((t) => [t.title, ...t.body]), ...HELP_GLOSSARY.map((g) => g.meaning)].join(' ');
    expect(all).not.toMatch(/Advancement|command palette|Actions/);
    expect(getHelpContent('advancement-tab')).toBe('');
  });
  it('brings the welcome tips back and tells the shell', () => {
    localStorage.setItem(SHEET_READY_DISMISSED_KEY, 'dismissed');
    localStorage.setItem(DM_WELCOME_DISMISSED_KEY, 'dismissed');
    const onShow = vi.fn();
    render(<HelpDialog onClose={vi.fn()} onShowWelcomeTips={onShow} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show the welcome tips again' }));
    expect(localStorage.getItem(SHEET_READY_DISMISSED_KEY)).toBeNull();
    expect(localStorage.getItem(DM_WELCOME_DISMISSED_KEY)).toBeNull();
    expect(onShow).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toMatch(/tips are back/);
  });
  it('closes with the button and with Escape', () => {
    const onClose = vi.fn();
    render(<HelpDialog onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
describe('ways into Start here', () => {
  it('Quick tools > More has a Start here row', () => {
    const onOpenHelp = vi.fn();
    const onClose = vi.fn();
    render(
      <ActionSheet
        character={createCharacter('Tester')}
        history={[]}
        canUndo={false}
        onClearHistory={vi.fn()}
        onUndo={vi.fn()}
        onRollCheck={vi.fn()}
        onRest={vi.fn()}
        onRedeem={vi.fn()}
        onOpenHelp={onOpenHelp}
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^More/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Start here/ }));
    expect(onClose).toHaveBeenCalled();
    expect(onOpenHelp).toHaveBeenCalledTimes(1);
  });
  it('the Welcome screen offers it', () => {
    const onOpenHelp = vi.fn();
    render(<WelcomeScreen onCharacterReady={vi.fn()} onOpenHelp={onOpenHelp} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start here' }));
    expect(onOpenHelp).toHaveBeenCalledTimes(1);
  });
  it('Search finds the open-help action', () => {
    const index = buildSearchIndex(createCharacter('Tester'));
    expect(index.map((e) => e.id)).toContain('action-open-help');
  });
});
