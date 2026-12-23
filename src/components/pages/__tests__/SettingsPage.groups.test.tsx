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
describe('SettingsPage sections (declutter change 4)', () => {
  it('orders the sections Backup and share, Appearance, Optional rules, Role, Print', () => {
    renderSettings();
    const names = screen.getAllByRole('region').map((r) => r.getAttribute('aria-labelledby'));
    const headings = names
      .map((id) => (id ? document.getElementById(id)?.textContent : null))
      .filter((n): n is string => typeof n === 'string' && ['Backup and share', 'Appearance', 'Optional rules', 'Role', 'Print'].includes(n));
    expect(headings).toEqual(['Backup and share', 'Appearance', 'Optional rules', 'Role', 'Print']);
  });
  it('keeps the Assistant anchors settings-this-character and settings-this-device resolving', () => {
    renderSettings();
    expect(document.getElementById('settings-this-character')).toHaveTextContent('Optional rules');
    expect(document.getElementById('settings-this-device')).toHaveTextContent('Appearance');
    // The Data & Backup card anchor (fix-data-backup) is unchanged.
    expect(document.getElementById('fix-data-backup')).not.toBeNull();
  });
  it('puts the optional rules under Optional rules and no longer under a "This character" group', () => {
    renderSettings();
    const group = within(screen.getByRole('region', { name: 'Optional rules' }));
    expect(group.getByLabelText('Use encumbrance penalties')).toBeInTheDocument();
    expect(group.getByLabelText('Sidekicks')).toBeInTheDocument();
    expect(group.getByLabelText('Bastion')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'This character' })).toBeNull();
  });
  it('moves Ability Score Rolling out of the character options into a device-wide "Creation options" fold', () => {
    renderSettings();
    const group = within(screen.getByRole('region', { name: 'Optional rules' }));
    expect(group.getByText('Dice methods for new characters')).toBeInTheDocument();
    expect(screen.queryByText('Ability Score Rolling (House Rules)')).toBeNull();
    expect(group.getByLabelText('Enable 70+ Minimum Total')).toBeInTheDocument();
  });
  it('puts theme, text size, dice default under Appearance and backups under Backup and share', () => {
    renderSettings();
    const look = within(screen.getByRole('region', { name: 'Appearance' }));
    expect(look.getByRole('button', { name: /Switch to light theme/ })).toBeInTheDocument();
    expect(look.getByLabelText('Enter dice results manually')).toBeInTheDocument();
    const backup = within(screen.getByRole('region', { name: 'Backup and share' }));
    expect(backup.getByRole('button', { name: 'Copy link for my DM' })).toBeInTheDocument();
    expect(backup.getByRole('button', { name: 'Save to file' })).toBeInTheDocument();
    expect(backup.getByRole('button', { name: 'Restore from file' })).toBeInTheDocument();
    expect(backup.getByLabelText(/Automatic backups in this browser/)).toBeInTheDocument();
    expect(backup.queryByRole('button', { name: /Export/ })).toBeNull();
  });
  it('holds Dungeon Master mode under Role and printing under Print', () => {
    renderSettings();
    expect(within(screen.getByRole('region', { name: 'Role' })).getByLabelText('Dungeon Master mode')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Print' })).getByRole('button', { name: 'Print character sheet' })).toBeInTheDocument();
  });
  it('uses short rule names and keeps each citation in the hint', () => {
    renderSettings();
    const group = within(screen.getByRole('region', { name: 'Optional rules' }));
    expect(group.getByText('Retraining')).toBeInTheDocument();
    expect(group.getByText('Bastions')).toBeInTheDocument();
    expect(group.getByText(/DMG 2024 chapter 8, an optional rule/)).toBeInTheDocument();
    expect(group.getByText(/Tasha's Cauldron of Everything \(2020, 5e \/ 2014 rules\), "Changing a Skill"/)).toBeInTheDocument();
  });
});
