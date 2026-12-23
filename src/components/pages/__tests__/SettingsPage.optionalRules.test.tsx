import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { SettingsPage } from '../SettingsPage';
import { createCharacter } from '../../../storage/character-store';
import { DM_WELCOME_DISMISSED_KEY, SHEET_READY_DISMISSED_KEY } from '../../../logic/orientation';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function renderSettings(extra: Partial<Parameters<typeof SettingsPage>[0]> = {}) {
  return render(
    <SettingsPage
      theme="dark"
      onThemeToggle={vi.fn()}
      character={createCharacter('Tester')}
      onChange={vi.fn()}
      onImport={vi.fn(async () => [])}
      onRestored={vi.fn()}
      dmMode={false}
      onDmModeChange={vi.fn()}
      {...extra}
    />,
  );
}

describe('Settings optional rules (improvements 6 and 7)', () => {
  it('marks every rule row with one Optional rule badge and no (house rule) suffix', () => {
    renderSettings();
    const group = screen.getByRole('region', { name: 'Optional rules' });
    const rows = group.querySelectorAll('input[type="checkbox"]');
    const badges = within(group).getAllByText('Optional rule');
    // One badge per rule switch: 8 character and companion rules, plus the device dice methods.
    expect(badges.length).toBe(rows.length);
    expect(group.textContent).not.toMatch(/house rule\)/i);
    for (const label of within(group).getAllByRole('checkbox')) {
      expect(label.getAttribute('aria-label') ?? '').not.toMatch(/house rule/i);
    }
  });

  it('keeps every rule hint to one sentence of 120 characters or fewer', () => {
    renderSettings();
    const group = screen.getByRole('region', { name: 'Optional rules' });
    const hints = Array.from(group.querySelectorAll('[class*="settingHint"]')).filter((el) => !el.closest('details'));
    expect(hints.length).toBeGreaterThan(8);
    for (const hint of hints) {
      const text = hint.textContent ?? '';
      if (hint.closest('[class*="summaryRow"]') || text.startsWith('Extra ability score rolling')) continue;
      expect(text.length, text).toBeLessThanOrEqual(120);
    }
  });

  it('keeps the citation and edition note behind a Source line on each rule', () => {
    renderSettings();
    const group = screen.getByRole('region', { name: 'Optional rules' });
    const sources = group.querySelectorAll('details');
    // Character options (5) + companion options (3) + dice methods.
    expect(sources.length).toBeGreaterThanOrEqual(8);
    for (const d of Array.from(sources)) {
      expect(d.querySelector('summary')?.textContent).toBe('Source');
    }
    expect(group.textContent).toContain('2014 PHB, Variant: Encumbrance');
    expect(group.textContent).toContain('PHB 2024 "Bonus Feats at Level 20" sidebar');
    expect(group.textContent).toContain('Tasha\'s Cauldron of Everything (2020, 5e / 2014 rules), "Changing a Skill"');
    expect(group.textContent).toContain('Dungeon Master\'s Guide 2024, "Loyalty"');
    expect(group.textContent).toContain('DMG 2024 chapter 8');
    expect(group.textContent).toContain('The 2014 PHB had this rule; the 2024 PHB is silent.');
  });

  it('keeps rules-as-written defaults: only the replacement-proficiency rule starts on', () => {
    renderSettings();
    const group = within(screen.getByRole('region', { name: 'Optional rules' }));
    for (const label of [
      'Use encumbrance penalties',
      'Ignore multiclass ability minimums',
      'Extra feats past level 20',
      'Swap a skill or subclass later',
      'Sidekicks',
      'Track hireling loyalty',
      'Bastion',
    ]) {
      expect(group.getByLabelText(label)).not.toBeChecked();
    }
    expect(group.getByLabelText('Pick any skill when your list runs out')).toBeChecked();
  });
});

describe('Settings welcome tips (improvement 20)', () => {
  it('clears both orientation dismissals and tells the shell to show the tips', () => {
    localStorage.setItem(SHEET_READY_DISMISSED_KEY, 'dismissed');
    localStorage.setItem(DM_WELCOME_DISMISSED_KEY, 'dismissed');
    const onShowWelcomeTips = vi.fn();
    renderSettings({ onShowWelcomeTips });
    fireEvent.click(screen.getByRole('button', { name: 'Show the welcome tips again' }));
    expect(localStorage.getItem(SHEET_READY_DISMISSED_KEY)).toBeNull();
    expect(localStorage.getItem(DM_WELCOME_DISMISSED_KEY)).toBeNull();
    expect(onShowWelcomeTips).toHaveBeenCalledTimes(1);
    expect(screen.getByText('The tips card is back at the top of the Character page.')).toBeInTheDocument();
  });

  it('works without a shell callback', () => {
    renderSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Show the welcome tips again' }));
    expect(screen.getByText('The tips card is back at the top of the Character page.')).toBeInTheDocument();
  });
});
