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

  it('puts house rules, ability-score rolling and print under "This character"', () => {
    renderSettings();
    const group = within(screen.getByRole('region', { name: 'This character' }));
    expect(group.getByLabelText('Enable variant encumbrance (house rule)')).toBeInTheDocument();
    expect(group.getByLabelText('Sidekicks (house rule)')).toBeInTheDocument();
    expect(group.getByText('Ability Score Rolling (House Rules)')).toBeInTheDocument();
    expect(group.getByRole('button', { name: 'Print character sheet' })).toBeInTheDocument();
    expect(group.queryByRole('button', { name: 'Save to file' })).toBeNull();
    expect(group.queryByText('Move to another device')).toBeNull();
  });

  it('puts theme, dice default, DM mode, sharing and backups under "This device"', () => {
    renderSettings();
    const group = within(screen.getByRole('region', { name: 'This device' }));
    expect(group.getByRole('button', { name: /Switch to light theme/ })).toBeInTheDocument();
    expect(group.getByLabelText('Enter dice results manually')).toBeInTheDocument();
    expect(group.getByLabelText('Dungeon Master mode')).toBeInTheDocument();
    expect(group.getByRole('button', { name: 'Copy link for my DM' })).toBeInTheDocument();
    expect(group.getByRole('button', { name: 'Save to file' })).toBeInTheDocument();
    expect(group.getByRole('button', { name: 'Restore from file' })).toBeInTheDocument();
    expect(group.getByLabelText(/Automatic backups in this browser/)).toBeInTheDocument();
    expect(group.queryByLabelText('Enable variant encumbrance (house rule)')).toBeNull();
    expect(group.queryByRole('button', { name: /Export/ })).toBeNull();
  });
});
