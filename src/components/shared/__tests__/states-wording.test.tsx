import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { BLANK_CHARACTER } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';
import { getSuggestions } from '../../../logic/assistant/engine';
import { orderSuggestions } from '../../../logic/assistant/ordering';
import { SaveStatusBanner } from '../SaveStatusBanner';
import { OfflineIndicator } from '../OfflineIndicator';
import { UpdateBanner } from '../UpdateBanner';

vi.mock('../../../hooks/useOnlineStatus', () => ({ useOnlineStatus: () => false }));
vi.mock('../../../hooks/useSWUpdate', () => ({
  useSWUpdate: () => ({ updateAvailable: true, applying: false, error: null, applyUpdate: vi.fn(), dismiss: vi.fn() }),
}));

afterEach(cleanup);

describe('error and edge state wording (states.md)', () => {
  it('ST-1: a failed save says why it can happen, once', () => {
    render(<SaveStatusBanner state="failed" character={{ ...BLANK_CHARACTER, id: 'c1', name: 'Mira' }} savedTick={0} />);
    expect(screen.getByRole('alert')).toHaveTextContent('This can happen in a private window or when the browser storage is full.');
  });

  it('ST-2: the offline chip says Offline and explains that everything still works', () => {
    render(<OfflineIndicator />);
    const chip = screen.getByRole('status');
    expect(chip).toHaveAccessibleName('Offline');
    expect(chip).toHaveAttribute('aria-description', 'Everything still works. Changes are saved on this device.');
  });

  it('ST-8: the update banner says the version is ready and that changes are saved', () => {
    render(<UpdateBanner />);
    expect(screen.getByText('A new version is ready. Your changes are already saved.')).toBeInTheDocument();
  });

  it('ST-4: a blank sheet leads the To do list with choosing a class', () => {
    const blank = createCharacter('Blank');
    const first = orderSuggestions(getSuggestions(blank, { inCombat: false }), { inCombat: false })[0];
    expect(first.id).toBe('missing:foundation:class');
  });
});

describe('touch targets on coarse pointers (accessibility.md AX-2)', () => {
  // Shared controls that were 28 or 32 px and only grew below the phone breakpoint, so a tablet kept the small size.
  for (const file of ['ViewModeToggle', 'AddButton', 'Stepper', 'EditableField', 'EmptyState']) {
    it(`${file} has a 44px rule for (pointer: coarse)`, () => {
      const css = readFileSync(resolve(__dirname, `../${file}.module.css`), 'utf8');
      const block = /@media[^{]*\(pointer:\s*coarse\)[^{]*\{([\s\S]*)$/.exec(css);
      expect(block, file).not.toBeNull();
      expect(block![1]).toMatch(/min-height:\s*44px/);
    });
  }
});