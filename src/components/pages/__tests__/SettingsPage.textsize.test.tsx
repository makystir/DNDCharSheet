import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SettingsPage } from '../SettingsPage';
import { createCharacter } from '../../../storage/character-store';
import { TEXT_SIZE_KEY } from '../../../hooks/useTextSize';

afterEach(() => {
  localStorage.clear();
  document.documentElement.className = '';
});

function renderSettings() {
  const character = createCharacter('Tester');
  const onChange = vi.fn();
  render(
    <SettingsPage
      theme="dark"
      onThemeToggle={vi.fn()}
      character={character}
      onChange={onChange}
      onImport={vi.fn(async () => [])}
      onRestored={vi.fn()}
    />,
  );
  return { onChange };
}

describe('SettingsPage: text size', () => {
  it('defaults to Normal', () => {
    renderSettings();
    expect(screen.getByRole('button', { name: 'Normal' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Large' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('choosing a size persists it, sets the root class, and leaves the character alone', () => {
    const { onChange } = renderSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Larger' }));
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe('larger');
    expect(document.documentElement.classList.contains('text-size-larger')).toBe(true);
    expect(screen.getByRole('button', { name: 'Larger' })).toHaveAttribute('aria-pressed', 'true');
    expect(onChange).not.toHaveBeenCalled();
  });
});
