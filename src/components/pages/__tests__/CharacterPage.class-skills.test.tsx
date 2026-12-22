import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { CharacterPage } from '../CharacterPage';
import { createCharacter } from '../../../storage/character-store';
import { applyBackground } from '../../../logic/backgrounds';
import { useScrollToAnchor } from '../../../hooks/useScrollToAnchor';
import type { Character } from '../../../types/character';
afterEach(() => {
  cleanup();
  localStorage.clear();
});
// PHB 2024 "Core Wizard Traits": Skill Proficiencies; "Sage" grants Arcana and History.
const allocation = [{ ability: 'int' as const, amount: 2 }, { ability: 'con' as const, amount: 1 }];
function wizardSage(): Character {
  const base: Character = {
    ...createCharacter('Pip'),
    level: 1,
    classes: [{ id: 'wizard', level: 1, skillChoices: ['arcana', 'investigation'] }],
    species: { id: 'dwarf' } as never,
  };
  return applyBackground(base, 'sage' as never, { abilityAllocation: allocation, equipmentChoice: 'A' }, 1);
}
describe('Class & Features skill picker', () => {
  it('shows 1 of 2 chosen, flags the Sage duplicate, disables History and offers Replace', () => {
    const onChange = vi.fn();
    render(<CharacterPage character={wizardSage()} onChange={onChange} subTab="build" />);
    const block = document.getElementById('fix-class-skills')!;
    expect(block).not.toBeNull();
    const view = within(block);
    expect(view.getByRole('heading', { name: 'Skill proficiencies: choose 2 (1 of 2 chosen)' })).toBeTruthy();
    expect(view.getByText(/Duplicate: already granted by/)).toBeTruthy();
    expect((view.getByLabelText('History class proficiency') as HTMLInputElement).disabled).toBe(true);
    expect((view.getByLabelText('Medicine class proficiency') as HTMLInputElement).disabled).toBe(false);
    const insight = view.getByLabelText('Insight class proficiency') as HTMLInputElement;
    expect(insight.hasAttribute('data-anchor-focus')).toBe(true);
    fireEvent.click(view.getByRole('button', { name: 'Replace Arcana' }));
    expect(onChange.mock.calls[0]![0].classes[0].skillChoices).toEqual(['investigation']);
  });
  it('the Assistant jump opens the closed Class fold and focuses the first open checkbox', async () => {
    localStorage.setItem('dnd-collapse-class', 'false');
    render(<CharacterPage character={wizardSage()} onChange={vi.fn()} subTab="build" />);
    Element.prototype.scrollIntoView = vi.fn();
    renderHook(() => useScrollToAnchor('class-skills', 1, 'character', 'build'));
    await vi.waitFor(() => {
      const el = document.getElementById('fix-class-skills')!;
      expect(el.closest('[data-expanded="true"]')).not.toBeNull();
      expect(document.activeElement).toBe(screen.getByLabelText('Insight class proficiency'));
    });
  });
});
