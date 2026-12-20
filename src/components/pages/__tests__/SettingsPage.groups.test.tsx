import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { SettingsPage } from '../SettingsPage';
import { createCharacter } from '../../../storage/character-store';

function renderSettings() {
  render(
    <SettingsPage
      theme="dark"
      onThemeToggle={vi.fn()}
      character={createCharacter('Tester')}
      onChange={vi.fn()}
      onImport={vi.fn(async () => [])}
      onRestored={vi.fn()}
      dmMode={false}
      onDmModeChange={vi.fn()}
    />,
  );
}

describe('SettingsPage groups (O11)', () => {
  it('has a "This character" group and a "This device" group', () => {
    renderSettings();
    expect(screen.getByRole('region', { name: 'This character' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'This device' })).toBeInTheDocument();
  });

  it('puts house rules, ability-score rolling, share, print and export under "This character"', () => {
    renderSettings();
    const group = within(screen.getByRole('region', { name: 'This character' }));
    expect(group.getByLabelText('Enable variant encumbrance (house rule)')).toBeInTheDocument();
    expect(group.getByLabelText('Sidekicks (house rule)')).toBeInTheDocument();
    expect(group.getByText('Ability Score Rolling (House Rules)')).toBeInTheDocument();
    expect(group.getByText('Share (read-only link)')).toBeInTheDocument();
    expect(group.getByRole('button', { name: 'Print character sheet' })).toBeInTheDocument();
    expect(group.getByRole('button', { name: /Export current character/ })).toBeInTheDocument();
    expect(group.queryByRole('button', { name: /Download full backup/ })).toBeNull();
  });

  it('puts theme, dice default, DM mode and backups under "This device"', () => {
    renderSettings();
    const group = within(screen.getByRole('region', { name: 'This device' }));
    expect(group.getByRole('button', { name: /Switch to light theme/ })).toBeInTheDocument();
    expect(group.getByLabelText('Enter dice results manually')).toBeInTheDocument();
    expect(group.getByLabelText('Dungeon Master mode')).toBeInTheDocument();
    expect(group.getByRole('button', { name: /Download full backup/ })).toBeInTheDocument();
    expect(group.getByLabelText('Enable automatic backups')).toBeInTheDocument();
    expect(group.queryByLabelText('Enable variant encumbrance (house rule)')).toBeNull();
    expect(group.queryByRole('button', { name: /Export current character/ })).toBeNull();
  });
});
